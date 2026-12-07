
package ru.artem.lmp;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;

import androidx.core.content.ContextCompat;

import org.apache.cordova.CallbackContext;
import org.apache.cordova.CordovaPlugin;

import org.json.JSONArray;
import org.json.JSONException;

public class LmpPlayerPlugin extends CordovaPlugin {

    private static final int PICK_AUDIO = 1001;

    private CallbackContext pendingCallback;

    @Override
    public boolean execute(
        String action,
        JSONArray args,
        CallbackContext callback
    ) throws JSONException {

        if ("chooseTrack".equals(action)) {
            pendingCallback = callback;

            Intent intent = new Intent(
                Intent.ACTION_OPEN_DOCUMENT
            );

            intent.setType("audio/*");
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION |
                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
            );

            cordova.startActivityForResult(
                this, intent, PICK_AUDIO
            );

            return true;
        }

        if ("pause".equals(action)) {
            sendAction(LmpPlaybackService.ACTION_PAUSE);
            callback.success();
            return true;
        }

        if ("resume".equals(action)) {
            sendAction(LmpPlaybackService.ACTION_RESUME);
            callback.success();
            return true;
        }

        return false;
    }

    private void sendAction(String action) {
        Intent intent = new Intent(
            cordova.getActivity(),
            LmpPlaybackService.class
        );

        intent.setAction(action);

        cordova.getActivity().startService(intent);
    }

    @Override
    public void onActivityResult(
        int requestCode,
        int resultCode,
        Intent data
    ) {
        if (requestCode != PICK_AUDIO ||
            pendingCallback == null) {
            return;
        }

        CallbackContext callback = pendingCallback;
        pendingCallback = null;

        if (data == null || data.getData() == null) {
            callback.error("Файл не выбран");
            return;
        }

        Uri uri = data.getData();

        try {
            cordova.getActivity()
                .getContentResolver()
                .takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                );
        } catch (Exception ignored) {}

        String title = "Unknown track";

        try (Cursor cursor = cordova.getActivity()
            .getContentResolver()
            .query(uri, null, null, null, null)) {

            if (cursor != null &&
                cursor.moveToFirst()) {

                int index = cursor.getColumnIndex(
                    OpenableColumns.DISPLAY_NAME
                );

                if (index >= 0) {
                    title = cursor.getString(index);
                }
            }
        } catch (Exception ignored) {}

        Intent service = new Intent(
            cordova.getActivity(),
            LmpPlaybackService.class
        );

        service.setAction(LmpPlaybackService.ACTION_PLAY);
        service.putExtra(
            LmpPlaybackService.EXTRA_URI,
            uri.toString()
        );
        service.putExtra(
            LmpPlaybackService.EXTRA_TITLE,
            title
        );

        try {
            ContextCompat.startForegroundService(
                cordova.getActivity(),
                service
            );

            callback.success(title);

        } catch (Exception e) {
            callback.error(e.getMessage());
        }
    }
}
