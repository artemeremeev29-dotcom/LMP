
var exec = require("cordova/exec");

window.LMPAndroid = {
    chooseTrack: function(success, error) {
        exec(success, error, "LmpPlayerPlugin", "chooseTrack", []);
    },

    pause: function() {
        exec(null, null, "LmpPlayerPlugin", "pause", []);
    },

    resume: function() {
        exec(null, null, "LmpPlayerPlugin", "resume", []);
    }
};
