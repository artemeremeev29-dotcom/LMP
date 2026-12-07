
package ru.artem.lmp;

import android.content.Intent;
import android.net.Uri;

import androidx.annotation.Nullable;

import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

public class LmpPlaybackService extends MediaSessionService {

    public static final String ACTION_PLAY =
        "ru.artem.lmp.PLAY";

    public static final String ACTION_PAUSE =
        "ru.artem.lmp.PAUSE";

    public static final String ACTION_RESUME =
        "ru.artem.lmp.RESUME";

    public static final String EXTRA_URI = "uri";
    public static final String EXTRA_TITLE = "title";

    private ExoPlayer player;
    private MediaSession session;

    @Override
    public void onCreate() {
        super.onCreate();

        player = new ExoPlayer.Builder(this).build();

        session = new MediaSession.Builder(this, player)
            .setId("LMP_SESSION")
            .build();
    }

    @Override
    public int onStartCommand(
        Intent intent, int flags, int startId
    ) {
        if (intent != null) {
            String action = intent.getAction();

            if (ACTION_PLAY.equals(action)) {
                String uri = intent.getStringExtra(EXTRA_URI);
                String title = intent.getStringExtra(EXTRA_TITLE);

                if (uri != null) {
                    MediaMetadata metadata =
                        new MediaMetadata.Builder()
                            .setTitle(title == null ? "LMP" : title)
                            .build();

                    MediaItem item =
                        new MediaItem.Builder()
                            .setUri(Uri.parse(uri))
                            .setMediaMetadata(metadata)
                            .build();

                    player.setMediaItem(item);
                    player.prepare();
                    player.play();
                }
            }

            if (ACTION_PAUSE.equals(action)) {
                player.pause();
            }

            if (ACTION_RESUME.equals(action)) {
                player.play();
            }
        }

        return super.onStartCommand(intent, flags, startId);
    }

    @Nullable
    @Override
    public MediaSession onGetSession(
        MediaSession.ControllerInfo controller
    ) {
        return session;
    }

    @Override
    public void onDestroy() {
        if (session != null) {
            session.release();
        }

        if (player != null) {
            player.release();
        }

        super.onDestroy();
    }
}
