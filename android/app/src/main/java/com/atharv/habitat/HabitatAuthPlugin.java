package com.atharv.habitat;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.os.Build;
import android.os.Bundle;
import androidx.activity.result.ActivityResult;
import androidx.annotation.NonNull;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;

/**
 * Direct native Google ID-token provider for HABITAT.EXE.
 *
 * Runs Android 14-16 Credential Manager anchored to the foreground Activity first,
 * and seamlessly falls back to GoogleSignInClient (ID token + email only, avoiding
 * legacy GoogleAuthUtil scope token calls that fail on Vivo OriginOS / OEM ROMs).
 */
@CapacitorPlugin(name = "HabitatAuth")
public class HabitatAuthPlugin extends Plugin {

    @PluginMethod
    public void signInWithGoogle(final PluginCall call) {
        final Activity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.reject("Foreground activity unavailable for Google Sign-In.");
            return;
        }

        final String webClientId = resolveWebClientId(activity, call);
        if (webClientId == null || webClientId.isEmpty()) {
            call.reject(
                "Missing default_web_client_id resource. Ensure android/app/google-services.json was present at build time."
            );
            return;
        }

        boolean preferLegacy = Boolean.TRUE.equals(call.getBoolean("preferLegacy", false));
        if (preferLegacy) {
            activity.runOnUiThread(() -> launchLegacyGoogleSignIn(call, activity, webClientId));
            return;
        }

        try {
            Executor executor = Executors.newSingleThreadExecutor();
            GetGoogleIdOption googleIdOption = new GetGoogleIdOption.Builder()
                .setServerClientId(webClientId)
                .setFilterByAuthorizedAccounts(false)
                .setAutoSelectEnabled(false)
                .build();
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(googleIdOption)
                .build();
            CredentialManager credentialManager = CredentialManager.create(activity);
            credentialManager.getCredentialAsync(
                activity,
                request,
                null,
                executor,
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse response) {
                        try {
                            Credential credential = response.getCredential();
                            if (GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                Bundle data = credential.getData();
                                GoogleIdTokenCredential googleCred = GoogleIdTokenCredential.createFrom(data);
                                String idToken = googleCred.getIdToken();
                                if (idToken != null && !idToken.isEmpty()) {
                                    JSObject ret = new JSObject();
                                    ret.put("idToken", idToken);
                                    ret.put("email", googleCred.getId());
                                    ret.put("displayName", googleCred.getDisplayName());
                                    ret.put("source", "credential_manager");
                                    call.resolve(ret);
                                    return;
                                }
                            }
                        } catch (Exception ignored) {
                            // Fall through to legacy GoogleSignInClient
                        }
                        activity.runOnUiThread(() -> launchLegacyGoogleSignIn(call, activity, webClientId));
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException exception) {
                        if (isUserCancellation(exception)) {
                            call.reject("Sign-in cancelled.", "SIGN_IN_CANCELLED");
                            return;
                        }
                        // Vivo OriginOS & devices without Credential Manager autofill provider
                        // throw NoCredentialException / provider errors here -> fall back cleanly
                        activity.runOnUiThread(() -> launchLegacyGoogleSignIn(call, activity, webClientId));
                    }
                }
            );
        } catch (Exception err) {
            activity.runOnUiThread(() -> launchLegacyGoogleSignIn(call, activity, webClientId));
        }
    }

    private void launchLegacyGoogleSignIn(
        final PluginCall call,
        final Activity activity,
        final String webClientId
    ) {
        try {
            GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(webClientId)
                .requestEmail()
                .build();
            final GoogleSignInClient client = GoogleSignIn.getClient(activity, gso);
            client.signOut().addOnCompleteListener(activity, task -> {
                Intent signInIntent = client.getSignInIntent();
                startActivityForResult(call, signInIntent, "handleGoogleSignInResult");
            });
        } catch (Exception err) {
            call.reject("Unable to launch Google Sign-In picker: " + err.getMessage());
        }
    }

    @ActivityCallback
    public void handleGoogleSignInResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        Intent data = result.getData();
        if (data == null && result.getResultCode() == Activity.RESULT_CANCELED) {
            call.reject("Sign-in cancelled.", "SIGN_IN_CANCELLED");
            return;
        }
        try {
            Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
            GoogleSignInAccount account = task.getResult(ApiException.class);
            String idToken = account != null ? account.getIdToken() : null;
            if (idToken == null || idToken.isEmpty()) {
                call.reject(
                    "Google Sign-In completed without an ID token. Verify Web Client ID in google-services.json."
                );
                return;
            }
            JSObject ret = new JSObject();
            ret.put("idToken", idToken);
            ret.put("email", account.getEmail());
            ret.put("displayName", account.getDisplayName());
            ret.put("source", "google_signin_client");
            call.resolve(ret);
        } catch (ApiException e) {
            int code = e.getStatusCode();
            if (code == 12501 || code == 16) {
                call.reject("Sign-in cancelled.", "SIGN_IN_CANCELLED");
                return;
            }
            String sha1 = getRuntimeSigningSha1(getContext());
            if (code == 10) {
                call.reject(
                    "Google Sign-In Error 10 (SHA-1 mismatch). Active APK SHA-1: " +
                        sha1 +
                        ". Register this SHA-1 in Firebase Console -> Project Settings -> Android app.",
                    "GOOGLE_DEVELOPER_ERROR"
                );
                return;
            }
            if (code == 12500) {
                call.reject(
                    "Google Sign-In Error 12500: Ensure a Project Support Email is configured in Firebase Console -> Project Settings -> General and Google Play Services is updated.",
                    "GOOGLE_SIGN_IN_FAILED"
                );
                return;
            }
            if (code == 7) {
                call.reject(
                    "Network error during Google Sign-In (Code 7). Check your internet connection.",
                    "NETWORK_ERROR"
                );
                return;
            }
            call.reject(
                "Google Sign-In failed (Code " + code + "). APK SHA-1: " + sha1,
                "GOOGLE_API_ERROR_" + code
            );
        } catch (Exception err) {
            call.reject("Google Sign-In failed: " + err.getMessage());
        }
    }

    @PluginMethod
    public void signOut(final PluginCall call) {
        final Activity activity = getActivity();
        if (activity != null) {
            try {
                Executor executor = Executors.newSingleThreadExecutor();
                CredentialManager cm = CredentialManager.create(activity);
                cm.clearCredentialStateAsync(
                    new ClearCredentialStateRequest(),
                    null,
                    executor,
                    new CredentialManagerCallback<Void, ClearCredentialException>() {
                        @Override
                        public void onResult(Void res) {}

                        @Override
                        public void onError(@NonNull ClearCredentialException e) {}
                    }
                );
            } catch (Exception ignored) {}

            try {
                String webClientId = resolveWebClientId(activity, call);
                GoogleSignInOptions.Builder builder = new GoogleSignInOptions.Builder(
                    GoogleSignInOptions.DEFAULT_SIGN_IN
                ).requestEmail();
                if (webClientId != null && !webClientId.isEmpty()) {
                    builder.requestIdToken(webClientId);
                }
                GoogleSignIn.getClient(activity, builder.build()).signOut();
            } catch (Exception ignored) {}
        }
        call.resolve();
    }

    private boolean isUserCancellation(@NonNull GetCredentialException exception) {
        String type = exception.getType() != null ? exception.getType() : "";
        String cls = exception.getClass().getSimpleName();
        String msg = exception.getMessage() != null ? exception.getMessage().toLowerCase(Locale.US) : "";
        return (
            type.contains("CANCELED") ||
            type.contains("CANCELLED") ||
            cls.contains("Cancellation") ||
            msg.contains("canceled") ||
            msg.contains("cancelled") ||
            msg.contains("user canceled")
        );
    }

    private String resolveWebClientId(Context ctx, PluginCall call) {
        String overrideId = call != null ? call.getString("serverClientId") : null;
        if (overrideId != null && !overrideId.trim().isEmpty()) {
            return overrideId.trim();
        }
        int resId = ctx.getResources().getIdentifier("default_web_client_id", "string", ctx.getPackageName());
        if (resId != 0) {
            String val = ctx.getString(resId);
            if (!val.trim().isEmpty()) {
                return val.trim();
            }
        }
        return null;
    }

    private String getRuntimeSigningSha1(Context ctx) {
        if (ctx == null) return "unknown";
        try {
            PackageManager pm = ctx.getPackageManager();
            Signature[] sigs = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageInfo(
                    ctx.getPackageName(),
                    PackageManager.GET_SIGNING_CERTIFICATES
                );
                SigningInfo signingInfo = info.signingInfo;
                if (signingInfo != null) {
                    sigs = signingInfo.hasMultipleSigners()
                        ? signingInfo.getApkContentsSigners()
                        : signingInfo.getSigningCertificateHistory();
                }
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo info = pm.getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNATURES);
                sigs = info.signatures;
            }
            if (sigs != null && sigs.length > 0 && sigs[0] != null) {
                MessageDigest md = MessageDigest.getInstance("SHA-1");
                byte[] digest = md.digest(sigs[0].toByteArray());
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < digest.length; i++) {
                    if (i > 0) sb.append(':');
                    sb.append(String.format(Locale.US, "%02X", digest[i]));
                }
                return sb.toString();
            }
        } catch (Exception ignored) {}
        return "unknown";
    }
}
