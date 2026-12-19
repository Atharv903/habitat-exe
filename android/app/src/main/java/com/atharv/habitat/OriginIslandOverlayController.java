package com.atharv.habitat;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Display;
import android.view.DisplayCutout;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.WindowMetrics;
import android.view.animation.OvershootInterpolator;
import android.view.animation.PathInterpolator;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.content.res.ResourcesCompat;
import java.util.ArrayList;
import java.util.List;

/**
 * Renders HABITAT.EXE's theme-adaptive interactive reminder capsule as a
 * Dynamic-Island-style pill that grows out of the top camera cutout.
 *
 * - True stadium shape (radius = height / 2, clipped outline, 1dp hairline stroke).
 * - Horizontally centred on the display cutout (falls back to screen centre),
 *   clamped to the left/right safe insets.
 * - Dark bezel + lit theme-toned text so every theme keeps >= 4.5:1 contrast.
 * - Auto-collapses back into the cutout after 4.5s if untouched; swipe up to dismiss.
 * - Count habits show a circular `+` key that morphs into `✓` on the final tap.
 *
 * The overlay is a TYPE_APPLICATION_OVERLAY window (only drawn when the user has
 * granted "display over other apps"); the window is sized to the capsule so no
 * opaque/black backing area can ever show around it.
 */
public final class OriginIslandOverlayController {
    public interface ActionCallback {
        void onAction(String action, String habitId, int nextValue);
    }

    private static final OriginIslandOverlayController INSTANCE = new OriginIslandOverlayController();

    // Layout numbers (dp / sp).
    private static final int SCREEN_MARGIN_DP = 16;
    private static final int MAX_WIDTH_DP = 340;
    private static final int MIN_WIDTH_DP = 220;
    private static final int MIN_HEIGHT_DP = 60;
    private static final int PAD_H_DP = 16;
    private static final int PAD_V_DP = 10;
    private static final int BUTTON_DP = 38;
    private static final int GAP_BELOW_CUTOUT_DP = 6;
    private static final float START_SCALE = 0.3f;
    private static final long ENTER_MS = 380L;
    private static final long EXIT_MS = 260L;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private View activeRoot;
    private Animator activeAnimator;
    private Runnable autoDismissTask;

    private OriginIslandOverlayController() {}

    public static OriginIslandOverlayController getInstance() {
        return INSTANCE;
    }

    private int dp(Context ctx, float value) {
        return Math.round(
            TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                ctx.getResources().getDisplayMetrics()
            )
        );
    }

    private Typeface loadFont(Context ctx, int resId) {
        try {
            Typeface tf = ResourcesCompat.getFont(ctx, resId);
            if (tf != null) return tf;
        } catch (Exception ignored) {
            // Fall back to monospace
        }
        return Typeface.MONOSPACE;
    }

    private void vibrateTick(Context ctx, long durationMs) {
        try {
            Vibrator vib = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            if (vib == null || !vib.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vib.vibrate(VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                vib.vibrate(durationMs);
            }
        } catch (Exception ignored) {
            // Non-fatal
        }
    }

    /** OEM skins (e.g. Vivo OriginOS) may force-darken overlay views; opt out explicitly. */
    private void noForceDark(View v) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            v.setForceDarkAllowed(false);
        }
    }

    private int getStatusBarHeightPx(Context ctx) {
        int resId = ctx.getResources().getIdentifier("status_bar_height", "dimen", "android");
        return resId > 0 ? ctx.getResources().getDimensionPixelSize(resId) : dp(ctx, 24);
    }

    /** Screen geometry: full width, cutout bounding rect (or null) and safe insets. */
    private static final class ScreenGeometry {
        int width;
        Rect cutout; // top cutout bounding rect in screen coordinates, may be null
        int safeLeft;
        int safeRight;
    }

    private ScreenGeometry readGeometry(Context ctx, WindowManager wm) {
        ScreenGeometry g = new ScreenGeometry();
        DisplayMetrics dm = ctx.getResources().getDisplayMetrics();
        g.width = dm.widthPixels;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                WindowMetrics metrics = wm.getMaximumWindowMetrics();
                g.width = metrics.getBounds().width();
                WindowInsets insets = metrics.getWindowInsets();
                applyCutout(g, insets.getDisplayCutout());
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                Display display = wm.getDefaultDisplay();
                DisplayMetrics real = new DisplayMetrics();
                display.getRealMetrics(real);
                g.width = real.widthPixels;
                applyCutout(g, display.getCutout());
            }
        } catch (Exception ignored) {
            // Fall back to screen centre
        }
        return g;
    }

    private void applyCutout(ScreenGeometry g, DisplayCutout cutout) {
        if (cutout == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return;
        g.safeLeft = cutout.getSafeInsetLeft();
        g.safeRight = cutout.getSafeInsetRight();
        Rect top = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            Rect r = cutout.getBoundingRectTop();
            if (r != null && !r.isEmpty()) top = r;
        } else {
            for (Rect r : cutout.getBoundingRects()) {
                if (r != null && !r.isEmpty() && r.top <= 0) {
                    top = r;
                    break;
                }
            }
        }
        g.cutout = top;
    }

    private GradientDrawable pill(int fill, int stroke, int strokePx) {
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.RECTANGLE);
        d.setColor(fill);
        if (strokePx > 0) d.setStroke(strokePx, stroke);
        d.setCornerRadius(9999f); // re-set to height/2 once laid out
        return d;
    }

    private GradientDrawable circle(int fill, int stroke, int strokePx) {
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.OVAL);
        d.setColor(fill);
        if (strokePx > 0) d.setStroke(strokePx, stroke);
        return d;
    }

    public void show(
        Context appContext,
        String habitId,
        String habitName,
        String habitType,
        int initialValue,
        int targetValue,
        String subtitle,
        String themeName,
        int autoCollapseMs,
        ActionCallback callback
    ) {
        mainHandler.post(() -> {
            if (!Settings.canDrawOverlays(appContext)) return;
            dismissImmediate(appContext);

            WindowManager wm = (WindowManager) appContext.getSystemService(Context.WINDOW_SERVICE);
            if (wm == null) return;

            OriginIslandTheme theme = OriginIslandTheme.fromName(themeName);
            Typeface displayFont = loadFont(appContext, R.font.pixelify_sans);
            Typeface monoFont = loadFont(appContext, R.font.ibm_plex_mono);

            int safeTarget = Math.max(1, targetValue);
            boolean isCount = "count".equals(habitType) && safeTarget > 1;
            int[] currentVal = new int[] { Math.max(0, Math.min(safeTarget, initialValue)) };
            boolean[] completed = new boolean[] { currentVal[0] >= safeTarget };

            // ---- Geometry -------------------------------------------------------
            ScreenGeometry geo = readGeometry(appContext, wm);
            int margin = dp(appContext, SCREEN_MARGIN_DP);
            int availWidth = geo.width - Math.max(margin, geo.safeLeft + margin / 2)
                - Math.max(margin, geo.safeRight + margin / 2);
            int capWidth = Math.max(
                Math.min(dp(appContext, MIN_WIDTH_DP), availWidth),
                Math.min(dp(appContext, MAX_WIDTH_DP), availWidth)
            );
            int centerX = geo.cutout != null ? geo.cutout.centerX() : geo.width / 2;
            int minX = Math.max(margin, geo.safeLeft);
            int maxX = geo.width - Math.max(margin, geo.safeRight) - capWidth;
            int capX = centerX - capWidth / 2;
            if (maxX >= minX) capX = Math.max(minX, Math.min(maxX, capX));
            else capX = (geo.width - capWidth) / 2;

            int gap = dp(appContext, GAP_BELOW_CUTOUT_DP);
            // Window starts at the top of the cutout so the pill can morph out of it.
            int windowTop = geo.cutout != null ? Math.max(0, geo.cutout.top) : 0;
            int capTop = geo.cutout != null
                ? geo.cutout.bottom + gap
                : getStatusBarHeightPx(appContext) + gap / 2;
            int capTopInWindow = Math.max(0, capTop - windowTop);
            int cutoutCenterYInWindow = geo.cutout != null
                ? geo.cutout.centerY() - windowTop
                : getStatusBarHeightPx(appContext) / 2;
            // Transparent slack around the pill so the spring overshoot is never clipped
            // by the window bounds (the window itself has no background).
            int slack = dp(appContext, 8);

            // ---- Views ----------------------------------------------------------
            FrameLayout wrapper = new FrameLayout(appContext);
            wrapper.setBackgroundColor(Color.TRANSPARENT);
            wrapper.setClipChildren(false);
            wrapper.setClipToPadding(false);
            wrapper.setPadding(0, 0, 0, slack);
            noForceDark(wrapper);

            LinearLayout capsule = new LinearLayout(appContext);
            capsule.setOrientation(LinearLayout.HORIZONTAL);
            capsule.setGravity(Gravity.CENTER_VERTICAL);
            int padH = dp(appContext, PAD_H_DP);
            int padV = dp(appContext, PAD_V_DP);
            capsule.setPadding(padH, padV, padH, padV);
            capsule.setMinimumHeight(dp(appContext, MIN_HEIGHT_DP));
            GradientDrawable capsuleBg = pill(theme.islandBg, theme.islandStroke, Math.max(1, dp(appContext, 1)));
            capsule.setBackground(capsuleBg);
            capsule.setOutlineProvider(new ViewOutlineProvider() {
                @Override
                public void getOutline(View view, Outline outline) {
                    int h = view.getHeight();
                    outline.setRoundRect(0, 0, view.getWidth(), h, h / 2f);
                }
            });
            capsule.setClipToOutline(true);
            capsule.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
                int h = b - t;
                if (h != ob - ot) {
                    capsuleBg.setCornerRadius(h / 2f);
                    v.invalidateOutline();
                }
            });
            noForceDark(capsule);

            LinearLayout leftCol = new LinearLayout(appContext);
            leftCol.setOrientation(LinearLayout.VERTICAL);
            leftCol.setGravity(Gravity.CENTER_VERTICAL);
            LinearLayout.LayoutParams leftParams = new LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
            );
            leftParams.setMarginEnd(dp(appContext, 12));
            leftParams.gravity = Gravity.CENTER_VERTICAL;
            leftCol.setLayoutParams(leftParams);
            noForceDark(leftCol);

            TextView titleView = new TextView(appContext);
            titleView.setText(habitName);
            titleView.setTypeface(displayFont, Typeface.BOLD);
            titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            titleView.setTextColor(theme.islandText);
            titleView.setIncludeFontPadding(false);
            titleView.setSingleLine(true);
            titleView.setEllipsize(TextUtils.TruncateAt.END);
            titleView.setBackgroundColor(Color.TRANSPARENT);
            noForceDark(titleView);
            leftCol.addView(titleView, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ));

            // Subtitle row: subtitle text + inline segmented pips (count habits).
            LinearLayout subRow = new LinearLayout(appContext);
            subRow.setOrientation(LinearLayout.HORIZONTAL);
            subRow.setGravity(Gravity.CENTER_VERTICAL);
            LinearLayout.LayoutParams subRowLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            );
            subRowLp.topMargin = dp(appContext, 4);
            noForceDark(subRow);

            TextView subView = new TextView(appContext);
            subView.setText(subtitle != null && !subtitle.isEmpty() ? subtitle : "Scheduled now");
            subView.setTypeface(monoFont);
            subView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            subView.setTextColor(theme.islandTextMuted);
            subView.setIncludeFontPadding(false);
            subView.setSingleLine(true);
            subView.setEllipsize(TextUtils.TruncateAt.END);
            subView.setBackgroundColor(Color.TRANSPARENT);
            noForceDark(subView);
            subRow.addView(subView, new LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
            ));

            List<View> pipViews = new ArrayList<>();
            int pipCount = isCount ? Math.min(8, safeTarget) : 0;
            if (isCount) {
                LinearLayout pipRow = new LinearLayout(appContext);
                pipRow.setOrientation(LinearLayout.HORIZONTAL);
                pipRow.setGravity(Gravity.CENTER_VERTICAL);
                LinearLayout.LayoutParams pipRowLp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                );
                pipRowLp.setMarginStart(dp(appContext, 8));
                pipRowLp.gravity = Gravity.CENTER_VERTICAL;
                noForceDark(pipRow);
                int pipW = dp(appContext, pipCount > 5 ? 7 : 10);
                for (int i = 0; i < pipCount; i++) {
                    View pip = new View(appContext);
                    LinearLayout.LayoutParams pLp = new LinearLayout.LayoutParams(pipW, dp(appContext, 4));
                    if (i > 0) pLp.setMarginStart(dp(appContext, 3));
                    noForceDark(pip);
                    pipRow.addView(pip, pLp);
                    pipViews.add(pip);
                }
                subRow.addView(pipRow, pipRowLp);
            }
            leftCol.addView(subRow, subRowLp);

            // Right circular action key: `+` (count) or rocker OFF/ON (boolean).
            TextView actionBtn = new TextView(appContext);
            actionBtn.setTypeface(monoFont, Typeface.BOLD);
            actionBtn.setGravity(Gravity.CENTER);
            actionBtn.setIncludeFontPadding(false);
            actionBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, isCount ? 18 : 10);
            int btnSize = dp(appContext, BUTTON_DP);
            LinearLayout.LayoutParams btnParams = new LinearLayout.LayoutParams(btnSize, btnSize);
            btnParams.gravity = Gravity.CENTER_VERTICAL;
            actionBtn.setLayoutParams(btnParams);
            actionBtn.setOutlineProvider(ViewOutlineProvider.BACKGROUND);
            actionBtn.setClipToOutline(true);
            noForceDark(actionBtn);

            int strokePx = Math.max(1, dp(appContext, 1));
            Runnable refreshVisuals = () -> {
                boolean isDone = completed[0];
                if (isCount) {
                    int litPips = isDone
                        ? pipCount
                        : Math.round(((float) currentVal[0] / (float) safeTarget) * pipCount);
                    int litColor = isDone ? theme.islandDone : theme.islandAccent;
                    for (int i = 0; i < pipViews.size(); i++) {
                        GradientDrawable seg = new GradientDrawable();
                        seg.setColor(i < litPips ? litColor : theme.islandPipEmpty);
                        seg.setCornerRadius(dp(appContext, 2));
                        pipViews.get(i).setBackground(seg);
                    }
                    if (isDone) {
                        subView.setText(safeTarget + "/" + safeTarget + " · Cleared");
                        actionBtn.setText("✓");
                        actionBtn.setBackground(circle(theme.islandDone, theme.islandDone, 0));
                        actionBtn.setTextColor(theme.islandBg);
                    } else {
                        subView.setText(currentVal[0] + "/" + safeTarget + " · Tap +");
                        actionBtn.setText("+");
                        actionBtn.setBackground(circle(theme.islandButtonBg, theme.islandStroke, strokePx));
                        actionBtn.setTextColor(theme.islandText);
                    }
                } else {
                    if (isDone) {
                        subView.setText("Cleared");
                        actionBtn.setText("ON");
                        actionBtn.setBackground(circle(theme.islandDone, theme.islandDone, 0));
                        actionBtn.setTextColor(theme.islandBg);
                    } else {
                        actionBtn.setText("OFF");
                        actionBtn.setBackground(circle(theme.islandButtonBg, theme.islandStroke, strokePx));
                        actionBtn.setTextColor(theme.islandTextMuted);
                    }
                }
            };

            refreshVisuals.run();

            int collapseDelay = Math.max(2500, autoCollapseMs > 0 ? autoCollapseMs : 4500);
            Runnable scheduleAutoCollapse = () -> {
                if (autoDismissTask != null) mainHandler.removeCallbacks(autoDismissTask);
                autoDismissTask = () -> dismissAnimated(appContext);
                mainHandler.postDelayed(autoDismissTask, collapseDelay);
            };

            actionBtn.setOnClickListener((v) -> {
                vibrateTick(appContext, isCount && currentVal[0] + 1 < safeTarget ? 16L : 30L);
                if (isCount) {
                    if (completed[0]) return;
                    currentVal[0] = Math.min(safeTarget, currentVal[0] + 1);
                    boolean nowDone = currentVal[0] >= safeTarget;
                    completed[0] = nowDone;

                    // Tactile key micro-morph (+ -> ✓ on the final iteration)
                    actionBtn.animate().scaleX(0.84f).scaleY(0.84f).setDuration(85)
                        .withEndAction(() -> {
                            refreshVisuals.run();
                            actionBtn.animate().scaleX(1f).scaleY(1f).setDuration(150)
                                .setInterpolator(new PathInterpolator(0.22f, 1f, 0.36f, 1f))
                                .start();
                        })
                        .start();

                    if (callback != null) {
                        callback.onAction("step", habitId, currentVal[0]);
                    }
                    if (nowDone) {
                        if (autoDismissTask != null) mainHandler.removeCallbacks(autoDismissTask);
                        autoDismissTask = () -> dismissAnimated(appContext);
                        mainHandler.postDelayed(autoDismissTask, 950);
                    } else {
                        scheduleAutoCollapse.run();
                    }
                } else {
                    if (completed[0]) return;
                    completed[0] = true;
                    actionBtn.animate().scaleX(0.88f).scaleY(0.88f).setDuration(85)
                        .withEndAction(() -> {
                            refreshVisuals.run();
                            actionBtn.animate().scaleX(1f).scaleY(1f).setDuration(150)
                                .setInterpolator(new PathInterpolator(0.22f, 1f, 0.36f, 1f))
                                .start();
                        })
                        .start();
                    if (callback != null) {
                        callback.onAction("done", habitId, 1);
                    }
                    if (autoDismissTask != null) mainHandler.removeCallbacks(autoDismissTask);
                    autoDismissTask = () -> dismissAnimated(appContext);
                    mainHandler.postDelayed(autoDismissTask, 850);
                }
            });

            // Swipe up to dismiss early
            final float[] touchStartY = new float[1];
            capsule.setClickable(true);
            capsule.setOnTouchListener((v, event) -> {
                if (event.getAction() == MotionEvent.ACTION_DOWN) {
                    touchStartY[0] = event.getRawY();
                    return true;
                } else if (event.getAction() == MotionEvent.ACTION_UP) {
                    if (touchStartY[0] - event.getRawY() > dp(appContext, 20)) {
                        dismissAnimated(appContext);
                        return true;
                    }
                }
                return false;
            });

            capsule.addView(leftCol);
            capsule.addView(actionBtn);

            FrameLayout.LayoutParams capLp = new FrameLayout.LayoutParams(
                capWidth,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.TOP | Gravity.START
            );
            capLp.topMargin = capTopInWindow;
            capLp.leftMargin = slack;
            wrapper.addView(capsule, capLp);

            int overlayType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;

            WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                capWidth + 2 * slack,
                WindowManager.LayoutParams.WRAP_CONTENT,
                overlayType,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                    | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                    | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                    | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                    | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                PixelFormat.TRANSLUCENT
            );
            params.gravity = Gravity.TOP | Gravity.LEFT;
            params.x = capX - slack;
            params.y = windowTop;
            params.dimAmount = 0f;
            params.windowAnimations = 0;
            params.setTitle("HabitatOriginIsland");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                params.setFitInsetsTypes(0);
                params.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                params.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            }

            // Start as a small pill sitting on the cutout, pivoting from top-centre.
            capsule.setPivotX(capWidth / 2f);
            capsule.setPivotY(0f);
            capsule.setScaleX(START_SCALE);
            capsule.setScaleY(START_SCALE);
            capsule.setAlpha(0f);
            float startTranslation = -Math.max(0, capTopInWindow - cutoutCenterYInWindow);
            capsule.setTranslationY(startTranslation);
            capsule.setTag(startTranslation);

            try {
                wm.addView(wrapper, params);
                activeRoot = wrapper;
                AnimatorSet enter = new AnimatorSet();
                ObjectAnimator sx = ObjectAnimator.ofFloat(capsule, View.SCALE_X, START_SCALE, 1f);
                ObjectAnimator sy = ObjectAnimator.ofFloat(capsule, View.SCALE_Y, START_SCALE, 1f);
                ObjectAnimator ty = ObjectAnimator.ofFloat(capsule, View.TRANSLATION_Y, startTranslation, 0f);
                OvershootInterpolator spring = new OvershootInterpolator(0.9f);
                sx.setInterpolator(spring);
                sy.setInterpolator(spring);
                ty.setInterpolator(spring);
                sx.setDuration(ENTER_MS);
                sy.setDuration(ENTER_MS);
                ty.setDuration(ENTER_MS);
                ObjectAnimator fade = ObjectAnimator.ofFloat(capsule, View.ALPHA, 0f, 1f);
                fade.setDuration(180);
                fade.setInterpolator(new PathInterpolator(0f, 0f, 0.2f, 1f));
                enter.playTogether(sx, sy, ty, fade);
                activeAnimator = enter;
                enter.start();
                scheduleAutoCollapse.run();
            } catch (Exception ignored) {
                activeRoot = null;
                activeAnimator = null;
            }
        });
    }

    public void dismissAnimated(Context appContext) {
        mainHandler.post(() -> {
            if (autoDismissTask != null) {
                mainHandler.removeCallbacks(autoDismissTask);
                autoDismissTask = null;
            }
            View root = activeRoot;
            if (root == null) return;
            if (activeAnimator != null) {
                activeAnimator.cancel();
                activeAnimator = null;
            }
            View child = (root instanceof ViewGroup && ((ViewGroup) root).getChildCount() > 0)
                ? ((ViewGroup) root).getChildAt(0)
                : root;
            float endTranslation = child.getTag() instanceof Float ? (Float) child.getTag() : -dp(appContext, 10);
            child.setPivotX(child.getWidth() / 2f);
            child.setPivotY(0f);

            PathInterpolator accel = new PathInterpolator(0.4f, 0f, 1f, 1f);
            AnimatorSet exit = new AnimatorSet();
            ObjectAnimator sx = ObjectAnimator.ofFloat(child, View.SCALE_X, child.getScaleX(), START_SCALE);
            ObjectAnimator sy = ObjectAnimator.ofFloat(child, View.SCALE_Y, child.getScaleY(), START_SCALE);
            ObjectAnimator ty = ObjectAnimator.ofFloat(child, View.TRANSLATION_Y, child.getTranslationY(), endTranslation);
            ObjectAnimator fade = ObjectAnimator.ofFloat(child, View.ALPHA, child.getAlpha(), 0f);
            fade.setStartDelay(EXIT_MS / 3);
            fade.setDuration(EXIT_MS - EXIT_MS / 3);
            sx.setDuration(EXIT_MS);
            sy.setDuration(EXIT_MS);
            ty.setDuration(EXIT_MS);
            exit.playTogether(sx, sy, ty, fade);
            exit.setInterpolator(accel);
            exit.addListener(new AnimatorListenerAdapter() {
                private boolean cancelled;

                @Override
                public void onAnimationCancel(Animator animation) {
                    cancelled = true;
                }

                @Override
                public void onAnimationEnd(Animator animation) {
                    if (!cancelled && activeRoot == root) {
                        dismissImmediate(appContext);
                    }
                }
            });
            activeAnimator = exit;
            exit.start();
        });
    }

    private void dismissImmediate(Context appContext) {
        if (autoDismissTask != null) {
            mainHandler.removeCallbacks(autoDismissTask);
            autoDismissTask = null;
        }
        if (activeAnimator != null) {
            Animator a = activeAnimator;
            activeAnimator = null;
            a.cancel();
        }
        if (activeRoot != null) {
            View root = activeRoot;
            activeRoot = null;
            try {
                WindowManager wm = (WindowManager) appContext.getSystemService(Context.WINDOW_SERVICE);
                if (wm != null) wm.removeView(root);
            } catch (Exception ignored) {
                // Already detached
            }
        }
    }
}
