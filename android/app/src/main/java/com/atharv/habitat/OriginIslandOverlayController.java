package com.atharv.habitat;

import android.content.Context;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewPropertyAnimator;
import android.view.WindowManager;
import android.view.animation.PathInterpolator;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.content.res.ResourcesCompat;
import java.util.ArrayList;
import java.util.List;

/**
 * Renders HABITAT.EXE's delicate, theme-adaptive interactive reminder capsule
 * anchored over the top camera cutout / Origin Island region.
 *
 * - Matches active in-app theme colors, borders, and bundled pixel fonts.
 * - Auto-collapses gently after 4.5s if untouched.
 * - Multi-iteration count habits show a `+` keycap that morphs into a liminal `✓`
 *   completion state when the final iteration is tapped.
 */
public final class OriginIslandOverlayController {
    public interface ActionCallback {
        void onAction(String action, String habitId, int nextValue);
    }

    private static final OriginIslandOverlayController INSTANCE = new OriginIslandOverlayController();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private View activeRoot;
    private ViewPropertyAnimator activeAnimator;
    private Runnable autoDismissTask;

    private OriginIslandOverlayController() {}

    public static OriginIslandOverlayController getInstance() {
        return INSTANCE;
    }

    private int dp(Context ctx, int value) {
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

    private int getTopInsetPx(Context ctx) {
        int resId = ctx.getResources().getIdentifier("status_bar_height", "dimen", "android");
        int barH = resId > 0 ? ctx.getResources().getDimensionPixelSize(resId) : dp(ctx, 28);
        return barH + dp(ctx, 6);
    }

    private GradientDrawable box(int fill, int stroke, int strokePx, int radiusPx) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setStroke(strokePx, stroke);
        d.setCornerRadius(radiusPx);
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

            FrameLayout wrapper = new FrameLayout(appContext);
            int padTop = dp(appContext, 10);
            int padSide = dp(appContext, 12);
            wrapper.setPadding(padSide, padTop, padSide, dp(appContext, 8));

            LinearLayout capsule = new LinearLayout(appContext);
            capsule.setOrientation(LinearLayout.HORIZONTAL);
            capsule.setGravity(Gravity.CENTER_VERTICAL);
            capsule.setPadding(dp(appContext, 14), dp(appContext, 10), dp(appContext, 12), dp(appContext, 10));
            capsule.setBackground(box(theme.bg, theme.border, dp(appContext, 1), dp(appContext, 4)));
            capsule.setElevation(dp(appContext, 8));

            LinearLayout leftCol = new LinearLayout(appContext);
            leftCol.setOrientation(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams leftParams = new LinearLayout.LayoutParams(
                0,
                LinearLayout.LayoutParams.WRAP_CONTENT,
                1f
            );
            leftParams.setMarginEnd(dp(appContext, 12));
            leftCol.setLayoutParams(leftParams);

            TextView titleView = new TextView(appContext);
            titleView.setText(habitName);
            titleView.setTypeface(displayFont, Typeface.BOLD);
            titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
            titleView.setTextColor(theme.textPrimary);
            titleView.setSingleLine(true);
            titleView.setEllipsize(TextUtils.TruncateAt.END);
            leftCol.addView(titleView);

            TextView subView = new TextView(appContext);
            subView.setText(subtitle != null && !subtitle.isEmpty() ? subtitle : "Scheduled now");
            subView.setTypeface(monoFont);
            subView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            subView.setTextColor(theme.textMuted);
            subView.setSingleLine(true);
            subView.setEllipsize(TextUtils.TruncateAt.END);
            leftCol.addView(subView);

            List<View> pipViews = new ArrayList<>();
            int pipCount = isCount ? Math.min(8, safeTarget) : 0;
            if (isCount) {
                LinearLayout pipRow = new LinearLayout(appContext);
                pipRow.setOrientation(LinearLayout.HORIZONTAL);
                LinearLayout.LayoutParams pipRowParams = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                );
                pipRowParams.topMargin = dp(appContext, 6);
                pipRow.setLayoutParams(pipRowParams);

                for (int i = 0; i < pipCount; i++) {
                    View pip = new View(appContext);
                    LinearLayout.LayoutParams pLp = new LinearLayout.LayoutParams(
                        dp(appContext, 14),
                        dp(appContext, 4)
                    );
                    if (i > 0) pLp.setMarginStart(dp(appContext, 4));
                    pip.setLayoutParams(pLp);
                    pipRow.addView(pip);
                    pipViews.add(pip);
                }
                leftCol.addView(pipRow);
            }

            // Right tactile hardware keycap / rocker button
            TextView actionBtn = new TextView(appContext);
            actionBtn.setTypeface(monoFont);
            actionBtn.setGravity(Gravity.CENTER);
            actionBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, isCount ? 18 : 12);
            LinearLayout.LayoutParams btnParams = new LinearLayout.LayoutParams(
                dp(appContext, isCount ? 42 : 56),
                dp(appContext, 36)
            );
            actionBtn.setLayoutParams(btnParams);

            Runnable refreshVisuals = () -> {
                boolean isDone = completed[0];
                if (isCount) {
                    int litPips = isDone
                        ? pipCount
                        : Math.round(((float) currentVal[0] / (float) safeTarget) * pipCount);
                    int litColor = isDone ? theme.accentClean : theme.accentOn;
                    for (int i = 0; i < pipViews.size(); i++) {
                        pipViews.get(i).setBackground(
                            box(i < litPips ? litColor : theme.pipEmpty, theme.border, 1, 1)
                        );
                    }
                    if (isDone) {
                        subView.setText(safeTarget + "/" + safeTarget + " · Cleared");
                        actionBtn.setText("✓");
                        if (theme.isMonochromeLcd) {
                            actionBtn.setBackground(box(theme.textPrimary, theme.border, dp(appContext, 1), dp(appContext, 2)));
                            actionBtn.setTextColor(theme.bg);
                        } else {
                            actionBtn.setBackground(box(theme.keyBg, theme.accentClean, dp(appContext, 1), dp(appContext, 2)));
                            actionBtn.setTextColor(theme.accentClean);
                        }
                    } else {
                        subView.setText(currentVal[0] + "/" + safeTarget + " · Tap +");
                        actionBtn.setText("+");
                        actionBtn.setBackground(box(theme.keyBg, theme.border, dp(appContext, 1), dp(appContext, 2)));
                        actionBtn.setTextColor(theme.keyText);
                    }
                } else {
                    if (isDone) {
                        subView.setText("Cleared");
                        actionBtn.setText("ON");
                        if (theme.isMonochromeLcd) {
                            actionBtn.setBackground(box(theme.textPrimary, theme.border, dp(appContext, 1), dp(appContext, 2)));
                            actionBtn.setTextColor(theme.bg);
                        } else {
                            actionBtn.setBackground(box(theme.keyBg, theme.accentClean, dp(appContext, 1), dp(appContext, 2)));
                            actionBtn.setTextColor(theme.accentClean);
                        }
                    } else {
                        actionBtn.setText("OFF");
                        actionBtn.setBackground(box(theme.keyBg, theme.border, dp(appContext, 1), dp(appContext, 2)));
                        actionBtn.setTextColor(theme.textMuted);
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

                    // Delicate tactile keycap micro-morph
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

            int screenWidth = appContext.getResources().getDisplayMetrics().widthPixels;
            int capWidth = Math.min(dp(appContext, 308), Math.max(dp(appContext, 220), screenWidth - dp(appContext, 24)));
            FrameLayout.LayoutParams capLp = new FrameLayout.LayoutParams(
                capWidth,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.TOP | Gravity.CENTER_HORIZONTAL
            );
            wrapper.addView(capsule, capLp);

            int overlayType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;

            WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                overlayType,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                    | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                    | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT
            );
            params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            params.y = getTopInsetPx(appContext);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                params.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            }

            capsule.setScaleX(0.45f);
            capsule.setScaleY(0.28f);
            capsule.setAlpha(0f);
            capsule.setTranslationY(-dp(appContext, 10));

            try {
                wm.addView(wrapper, params);
                activeRoot = wrapper;
                activeAnimator = capsule.animate()
                    .scaleX(1f)
                    .scaleY(1f)
                    .alpha(1f)
                    .translationY(0f)
                    .setDuration(320)
                    .setInterpolator(new PathInterpolator(0.22f, 1f, 0.36f, 1f));
                activeAnimator.start();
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
            View child = (root instanceof FrameLayout && ((FrameLayout) root).getChildCount() > 0)
                ? ((FrameLayout) root).getChildAt(0)
                : root;
            activeAnimator = child.animate()
                .scaleX(0.45f)
                .scaleY(0.28f)
                .alpha(0f)
                .translationY(-dp(appContext, 10))
                .setDuration(240)
                .setInterpolator(new PathInterpolator(0.4f, 0f, 1f, 1f))
                .withEndAction(() -> {
                    if (activeRoot == root) {
                        dismissImmediate(appContext);
                    }
                });
            activeAnimator.start();
        });
    }

    private void dismissImmediate(Context appContext) {
        if (autoDismissTask != null) {
            mainHandler.removeCallbacks(autoDismissTask);
            autoDismissTask = null;
        }
        if (activeAnimator != null) {
            activeAnimator.cancel();
            activeAnimator = null;
        }
        if (activeRoot != null) {
            try {
                WindowManager wm = (WindowManager) appContext.getSystemService(Context.WINDOW_SERVICE);
                if (wm != null) wm.removeView(activeRoot);
            } catch (Exception ignored) {
                // Already detached
            }
            activeRoot = null;
        }
    }
}
