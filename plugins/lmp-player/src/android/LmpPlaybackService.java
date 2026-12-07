
package ru.artem.lmp.player;

import android.content.Intent;
import android.os.Bundle;

import androidx.annotation.Nullable;

import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

public class LmpPlaybackService extends MediaSessionService {

    public static final String ACTION_PLAY = "ru.artem.lmp.PLAY";
    public static final String ACTION_PAUSE = "ru.artem.lmp.PAUSE";
    public static final String ACTION_RESUME = "ru.artem.lmp.RESUME";
    public static final String ACTION_STOP = "ru.artem.lmp.STOP";

    private ExoPlayer player;
    private MediaSession mediaSession;

    @Override
    public void onCreate() {
        super.onCreate();

        player = new ExoPlayer.Builder(this).build();

        mediaSession = new MediaSession.Builder(this, player)
                .setCallback(new MediaSession.Callback() {
                    @Override
                    public MediaSession.ConnectionResult onConnect(
                            MediaSession session,
                            MediaSession.ControllerInfo controller) {
                        return MediaSession.ConnectionResult
                                .accept(new MediaSession.ConnectionResult
                                        .AvailableSessionCommands.Builder()
                                        .build(),
                                        new MediaSession.ConnectionResult
                                        .AvailablePlayerCommands.Builder()
                                        .addAllCommands()
                                        .build());
                    }
                })
                .build();
    }

    @Nullable
    @Override
    public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            String action = intent.getAction();

            if (ACTION_PAUSE.equals(action)) {
                player.pause();
            } else if (ACTION_RESUME.equals(action)) {
                player.play();
            } else if (ACTION_STOP.equals(action)) {
                player.stop();
                stopSelf();
            } else if (ACTION_PLAY.equals(action)) {
                String uri = intent.getStringExtra("uri");

                if (uri != null) {
                    player.setMediaItem(MediaItem.fromUri(uri));
                    player.prepare();
                    player.play();
                }
            }
        }

        return super.onStartCommand(intent, flags, startId);
    }

    @Override
    public void onDestroy() {
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }

        if (player != null) {
            player.release();
            player = null;
        }

        super.onDestroy();
    }
}
