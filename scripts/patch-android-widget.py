#!/usr/bin/env python3
"""Install Lopyra's offline home-screen widget into a generated Capacitor Android project."""

from pathlib import Path
import re
import sys


PLUGIN_TEMPLATE = r"""package __PACKAGE__;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LopyraWidget")
public class LopyraWidgetPlugin extends Plugin {
    private static final String PREFS = "lopyra_home_widget";

    @PluginMethod
    public void updateWidget(PluginCall call) {
        Context context = getContext();
        SharedPreferences.Editor editor = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        editor.putString("monthlyLabel", safe(call.getString("monthlyLabel"), "MONTHLY SPEND"));
        editor.putString("monthlyValue", safe(call.getString("monthlyValue"), "—"));
        editor.putString("nextLabel", safe(call.getString("nextLabel"), "NEXT RENEWAL"));
        editor.putString("nextValue", safe(call.getString("nextValue"), "—"));
        editor.apply();

        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, LopyraWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(provider);
        for (int id : ids) {
            LopyraWidgetProvider.updateAppWidget(context, manager, id);
        }

        JSObject result = new JSObject();
        result.put("updated", ids.length);
        call.resolve(result);
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        Context context = getContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        boolean supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && manager.isRequestPinAppWidgetSupported();
        int count = manager.getAppWidgetIds(
                new ComponentName(context, LopyraWidgetProvider.class)).length;
        JSObject result = new JSObject();
        result.put("available", true);
        result.put("supported", supported);
        result.put("pinned", count > 0);
        result.put("count", count);
        call.resolve(result);
    }

    @PluginMethod
    public void requestPin(PluginCall call) {
        Context context = getContext();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            JSObject result = new JSObject();
            result.put("available", true);
            result.put("supported", false);
            result.put("requested", false);
            call.resolve(result);
            return;
        }

        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        boolean supported = manager.isRequestPinAppWidgetSupported();
        boolean requested = false;
        if (supported) {
            requested = manager.requestPinAppWidget(
                    new ComponentName(context, LopyraWidgetProvider.class), null, null);
        }

        JSObject result = new JSObject();
        result.put("available", true);
        result.put("supported", supported);
        result.put("requested", requested);
        result.put("pinned", manager.getAppWidgetIds(
                new ComponentName(context, LopyraWidgetProvider.class)).length > 0);
        call.resolve(result);
    }

    private static String safe(String value, String fallback) {
        if (value == null) return fallback;
        String cleaned = value.replaceAll("[\\p{Cntrl}]", "").trim();
        if (cleaned.isEmpty()) return fallback;
        return cleaned.length() > 120 ? cleaned.substring(0, 120) : cleaned;
    }
}
"""

PROVIDER_TEMPLATE = r"""package __PACKAGE__;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class LopyraWidgetProvider extends AppWidgetProvider {
    private static final String PREFS = "lopyra_home_widget";

    static void updateAppWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        SharedPreferences data = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.lopyra_widget);
        views.setTextViewText(R.id.widget_monthly_label,
                data.getString("monthlyLabel", "MONTHLY SPEND"));
        views.setTextViewText(R.id.widget_monthly_value,
                data.getString("monthlyValue", "—"));
        views.setTextViewText(R.id.widget_next_label,
                data.getString("nextLabel", "NEXT RENEWAL"));
        views.setTextViewText(R.id.widget_next_value,
                data.getString("nextValue", "—"));

        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pending = PendingIntent.getActivity(
                    context, appWidgetId, launch,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(R.id.widget_root, pending);
        }
        manager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) updateAppWidget(context, manager, id);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, LopyraWidgetProvider.class));
            for (int id : ids) updateAppWidget(context, manager, id);
        }
    }
}
"""

WIDGET_LAYOUT = """<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/lopyra_widget_background"
    android:gravity="center_vertical"
    android:orientation="vertical"
    android:padding="16dp">

    <TextView
        android:id="@+id/widget_brand"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="LOPYRA"
        android:textColor="#FF777D"
        android:textSize="10sp"
        android:textStyle="bold"
        android:letterSpacing="0.14" />

    <TextView
        android:id="@+id/widget_monthly_label"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="7dp"
        android:text="MONTHLY SPEND"
        android:textColor="#B9B6C0"
        android:textSize="10sp"
        android:textStyle="bold"
        android:textDirection="firstStrong" />

    <TextView
        android:id="@+id/widget_monthly_value"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="1dp"
        android:ellipsize="end"
        android:maxLines="1"
        android:text="0.00 DZD"
        android:textColor="#FFFFFF"
        android:textSize="24sp"
        android:textStyle="bold"
        android:textDirection="firstStrong" />

    <View
        android:layout_width="match_parent"
        android:layout_height="1dp"
        android:layout_marginTop="10dp"
        android:layout_marginBottom="8dp"
        android:background="#393039" />

    <TextView
        android:id="@+id/widget_next_label"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="NEXT RENEWAL"
        android:textColor="#B9B6C0"
        android:textSize="9sp"
        android:textStyle="bold"
        android:textDirection="firstStrong" />

    <TextView
        android:id="@+id/widget_next_value"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="3dp"
        android:ellipsize="end"
        android:maxLines="1"
        android:text="—"
        android:textColor="#FFFFFF"
        android:textSize="13sp"
        android:textStyle="bold"
        android:textDirection="firstStrong" />
</LinearLayout>
"""

WIDGET_BACKGROUND = """<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#111114" />
    <corners android:radius="20dp" />
    <stroke android:width="1dp" android:color="#393039" />
</shape>
"""

WIDGET_INFO = """<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="230dp"
    android:minHeight="132dp"
    android:minResizeWidth="180dp"
    android:minResizeHeight="110dp"
    android:initialLayout="@layout/lopyra_widget"
    android:resizeMode="horizontal|vertical"
    android:updatePeriodMillis="0"
    android:widgetCategory="home_screen"
    android:widgetFeatures="reconfigurable" />
"""

RECEIVER = """    <receiver
        android:name=".LopyraWidgetProvider"
        android:exported="true">
        <intent-filter>
            <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
        </intent-filter>
        <meta-data
            android:name="android.appwidget.provider"
            android:resource="@xml/lopyra_widget_info" />
    </receiver>
"""


def write_file(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def patch_main_activity(activity: Path, package_name: str) -> None:
    source = activity.read_text(encoding="utf-8")
    if "registerPlugin(LopyraWidgetPlugin.class)" in source:
        return

    import_line = "import android.os.Bundle;"
    if import_line not in source:
        package_end = re.search(r"^package [^;]+;\s*$", source, flags=re.MULTILINE)
        if not package_end:
            raise RuntimeError(f"Could not find Java package declaration in {activity}")
        source = source[:package_end.end()] + "\n\n" + import_line + source[package_end.end():]

    class_start = re.search(r"public class MainActivity extends BridgeActivity\s*\{", source)
    if not class_start:
        raise RuntimeError("Generated MainActivity does not extend BridgeActivity as expected.")

    method = """
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LopyraWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
"""
    source = source[:class_start.end()] + method + source[class_start.end():]
    activity.write_text(source, encoding="utf-8")


def patch_manifest(manifest: Path) -> None:
    source = manifest.read_text(encoding="utf-8")
    if "LopyraWidgetProvider" in source:
        return
    closing = "</application>"
    if closing not in source:
        raise RuntimeError("Android manifest has no closing application element.")
    source = source.replace(closing, RECEIVER + "\n" + closing, 1)
    manifest.write_text(source, encoding="utf-8")


def main() -> int:
    android_root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("android")
    app_root = android_root / "app"
    manifest = app_root / "src/main/AndroidManifest.xml"
    java_root = app_root / "src/main/java"
    activities = list(java_root.rglob("MainActivity.java"))
    if not manifest.is_file() or len(activities) != 1:
        raise SystemExit("Expected generated AndroidManifest.xml and exactly one MainActivity.java.")

    activity = activities[0]
    source = activity.read_text(encoding="utf-8")
    match = re.search(r"^package\s+([A-Za-z0-9_.]+);", source, flags=re.MULTILINE)
    if not match:
        raise SystemExit("Could not determine the generated Android package name.")
    package_name = match.group(1)
    java_dir = activity.parent

    plugin = PLUGIN_TEMPLATE.replace("__PACKAGE__", package_name)
    provider = PROVIDER_TEMPLATE.replace("__PACKAGE__", package_name)
    write_file(java_dir / "LopyraWidgetPlugin.java", plugin)
    write_file(java_dir / "LopyraWidgetProvider.java", provider)

    res = app_root / "src/main/res"
    write_file(res / "layout/lopyra_widget.xml", WIDGET_LAYOUT)
    write_file(res / "drawable/lopyra_widget_background.xml", WIDGET_BACKGROUND)
    write_file(res / "xml/lopyra_widget_info.xml", WIDGET_INFO)
    patch_main_activity(activity, package_name)
    patch_manifest(manifest)

    print("Installed Lopyra home-screen widget and Capacitor bridge.")
    print("Widget data stays local and is refreshed when subscription data changes.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
