
"use strict";

const $ = id => document.getElementById(id);
const on = (id, event, fn) => $(id)?.addEventListener(event, fn);
const set = (id, value) => { if ($(id)) $(id).textContent = value; };
const media = $("media"), grid = $("mediaGrid"), screen = $("screen");

let files = [], index = -1, db, url = null, filter = "all";
let shuffle = false, repeat = 0, speed = 1, audio, analyser, spectrumData;
let coverURLs = new Map(), raf = 0;

const video = f => f && (f.type?.startsWith("video/") ||
    /\.(mp4|mkv|avi|mov|webm|m4v|3gp)$/i.test(f.name));
const audioFile = f => f && (f.type?.startsWith("audio/") ||
    /\.(mp3|wav|flac|ogg|m4a|aac|wma|opus)$/i.test(f.name));
const current = () => files[index];
const name = f => f?.meta?.title || f?.name || "Без названия";
const artist = f => f?.meta?.artist || "Неизвестный исполнитель";
const fmt = n => {
    n = Number.isFinite(n) && n > 0 ? n : 0;
    return `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2,"0")}`;
};
const id = () => crypto.randomUUID?.() || Date.now() + Math.random();

function toast(msg) {
    let el = $("lmpToast");
    if (!el) {
        el = document.createElement("div");
        el.id = "lmpToast";
        document.body.append(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el.timer);
    el.timer = setTimeout(() => el.classList.remove("show"), 2200);
}

// ХРАНИЛИЩЕ

function openDB() {
    return new Promise((resolve,reject) => {
        const r = indexedDB.open("LMP_Library",1);
        r.onupgradeneeded = () => {
            if (!r.result.objectStoreNames.contains("media"))
                r.result.createObjectStore("media",{keyPath:"id"});
        };
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
    });
}

function store(mode, fn) {
    return new Promise((resolve,reject) => {
        const tx = db.transaction("media",mode);
        const req = fn(tx.objectStore("media"));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

const save = f => store("readwrite",s => s.put(f));
const erase = id => store("readwrite",s => s.delete(id));

async function init() {
    try {
        db = await openDB();
        files = await store("readonly",s => s.getAll());
        files.sort((a,b) => b.added-a.added);
        files.forEach(f => {
            if (f.cover) coverURLs.set(f.id,URL.createObjectURL(f.cover));
        });
        render();
    } catch(e) {
        console.error(e);
        toast("Ошибка хранилища");
    }
}

// ОБЛОЖКИ И ТЕГИ

function cover(el,f) {
    if (!el) return;
    el.replaceChildren();
    const src = f && coverURLs.get(f.id);
    if (src) {
        const img = new Image();
        img.src = src;
        img.alt = "Обложка";
        el.append(img);
    } else el.textContent = f ? (video(f) ? "▷" : "LMP") : "♫";
}

function tags(f) {
    if (!window.jsmediatags || !audioFile(f.file)) return;
    window.jsmediatags.read(f.file,{
        onSuccess: async r => {
            const t = r.tags || {};
            f.meta = {title:t.title,artist:t.artist,album:t.album};
            if (t.picture) {
                if (coverURLs.has(f.id)) URL.revokeObjectURL(coverURLs.get(f.id));
                f.cover = new Blob(
                    [new Uint8Array(t.picture.data)],
                    {type:t.picture.format || "image/jpeg"}
                );
                coverURLs.set(f.id,URL.createObjectURL(f.cover));
            }
            await save(f);
            render();
            if (current()?.id === f.id) updateInfo();
        },
        onError: () => {}
    });
}

function updateInfo() {
    const f = current();
    if (!f) return;
    set("trackName",name(f));
    set("trackType",video(f) ? "Видеофайл" : artist(f));
    set("expandedTrackName",name(f));
    set("expandedTrackType",video(f) ? "Видеофайл" : artist(f));
    set("stageFormat",f.name.split(".").pop().toUpperCase());
    cover($("miniCover"),f);
    cover($("expandedCover"),f);
}

// ДОБАВЛЕНИЕ

on("addButton","click",() => $("fileInput")?.click());

on("fileInput","change",async e => {
    for (const file of e.target.files) {
        if (!audioFile(file) && !video(file)) continue;
        if (files.some(f => f.name===file.name && f.size===file.size &&
            f.lastModified===file.lastModified)) continue;

        const f = {
            id:id(),file,name:file.name,type:file.type,size:file.size,
            lastModified:file.lastModified,added:Date.now(),
            favorite:false,lastPlayed:0,meta:null,cover:null
        };
        files.unshift(f);
        await save(f);
        tags(f);
    }
    e.target.value = "";
    render();
});

// СПИСОК

function visible() {
    let list = files.map((f,i) => ({f,i}));
    if (filter==="audio") list=list.filter(x=>audioFile(x.f));
    if (filter==="video") list=list.filter(x=>video(x.f));
    if (filter==="favorites") list=list.filter(x=>x.f.favorite);
    if (filter==="recent") list=list.filter(x=>x.f.lastPlayed)
        .sort((a,b)=>b.f.lastPlayed-a.f.lastPlayed);

    const q = $("searchInput")?.value.toLowerCase().trim() || "";
    return list.filter(({f})=>
        (f.name+" "+name(f)+" "+artist(f)).toLowerCase().includes(q)
    );
}

function render() {
    if (!grid) return;
    grid.replaceChildren();
    grid.classList.toggle("list-mode",window.listMode===true);

    const list = visible();
    if (!list.length) {
        const empty=document.createElement("div");
        empty.className="empty-library";
        empty.innerHTML="<h3>Медиатека пуста</h3><p>Добавь музыку или видео</p>";
        grid.append(empty);
        syncPlay();
        return;
    }

    list.forEach(({f,i}) => {
        const card=document.createElement("div");
        card.className="media-card"+(i===index?" active":"");
        card.dataset.index=i;

        const art=document.createElement("div");
        art.className="cover";
        cover(art,f);
        const badge=document.createElement("small");
        badge.textContent=f.name.split(".").pop().toUpperCase();
        art.append(badge);

        const info=document.createElement("div");
        info.className="card-info";
        const row=document.createElement("div");
        row.className="card-title-row";
        const title=document.createElement("strong");
        title.textContent=name(f);

        const bars=document.createElement("div");
        bars.className="track-spectrum";
        bars.innerHTML="<i></i><i></i><i></i>";
        bars.style.display=i===index?"flex":"none";
        row.append(title,bars);

        const sub=document.createElement("span");
        sub.textContent=video(f)?"Видео":artist(f);
        info.append(row,sub);

        const fav=document.createElement("button");
        fav.className="favorite";
        fav.dataset.fav=f.id;
        fav.textContent=f.favorite?"★":"☆";
        fav.title="Избранное";

        const del=document.createElement("button");
        del.className="remove-media";
        del.dataset.del=f.id;
        del.textContent="✕";
        del.title="Удалить";

        card.append(art,info,fav,del);
        grid.append(card);
    });
    syncPlay();
}

grid?.addEventListener("click",e=>{
    const fav=e.target.closest("[data-fav]");
    const del=e.target.closest("[data-del]");
    const card=e.target.closest(".media-card");

    if(fav) {
        const f=files.find(x=>x.id===fav.dataset.fav);
        if(f){f.favorite=!f.favorite;save(f);render();}
    } else if(del) removeFile(del.dataset.del);
    else if(card) playTrack(+card.dataset.index);
});

async function removeFile(id) {
    const i=files.findIndex(f=>f.id===id);
    if(i<0 || !confirm("Удалить файл из медиатеки?")) return;
    if(current()?.id===id) stop();
    if(coverURLs.has(id)) URL.revokeObjectURL(coverURLs.get(id));
    coverURLs.delete(id);
    await erase(id);
    files.splice(i,1);
    if(index>i) index--;
    render();
    toast("Файл удалён");
}

// СПЕКТР

function setupAudio() {
    if(analyser) return;
    try {
        const AC=window.AudioContext||window.webkitAudioContext;
        if(!AC) return;
        audio=new AC();
        analyser=audio.createAnalyser();
        analyser.fftSize=512;
        analyser.smoothingTimeConstant=.8;
        spectrumData=new Uint8Array(analyser.frequencyBinCount);
        audio.createMediaElementSource(media).connect(analyser);
        analyser.connect(audio.destination);
    } catch(e) {
        console.warn("Spectrum unavailable",e);
    }
}

function drawSpectrum() {
    cancelAnimationFrame(raf);

    const draw=()=>{
        raf=requestAnimationFrame(draw);

        const card=grid?.querySelector(
            `.media-card[data-index="${index}"] .track-spectrum`
        );

        if(!analyser || media.paused || index<0) {
            card?.querySelectorAll("i").forEach(bar=>bar.style.height="3px");
            $("expandedSpectrum")?.querySelectorAll("i")
                .forEach(bar=>bar.style.height="3px");
            return;
        }

        analyser.getByteFrequencyData(spectrumData);

        const heights=[3,3,3];
        [[2,12],[12,45],[45,110]].forEach(([a,b],i)=>{
            let sum=0;
            for(let n=a;n<b;n++) sum+=spectrumData[n]||0;
            heights[i]=3+sum/(b-a)/255*24;
        });

        card?.querySelectorAll("i").forEach((bar,i)=>{
            bar.style.height=heights[i]+"px";
        });

        $("expandedSpectrum")?.querySelectorAll("i").forEach((bar,i)=>{
            bar.style.height=heights[i]+"px";
        });
    };

    draw();
}

// PLAY / PAUSE

function syncPlay() {
    const icon=media.paused?"▶":"Ⅱ";
    ["playButton","expandedPlayButton","expandedPlay","videoPlayButton"]
        .forEach(id=>set(id,icon));

    grid?.querySelectorAll(".media-card").forEach(c=>{
        const active=+c.dataset.index===index;
        c.classList.toggle("active",active);
        const bars=c.querySelector(".track-spectrum");
        if(bars) bars.style.display=active?"flex":"none";
    });
}

async function playTrack(i) {
    if(i<0 || i>=files.length) return;
    if(url) URL.revokeObjectURL(url);

    index=i;
    const f=current(), isVid=video(f);
    url=URL.createObjectURL(f.file);
    media.src=url;
    media.load();
    media.style.display=isVid?"block":"none";

    if($("placeholder")) $("placeholder").style.display=isVid?"none":"grid";
    screen?.classList.toggle("video-active",isVid);
    updateInfo();

    f.lastPlayed=Date.now();
    await save(f);
    render();

    setupAudio();
    if(audio?.state==="suspended") await audio.resume().catch(()=>{});
    drawSpectrum();

    try {
        await media.play();
    } catch(e) {
        console.warn(e);
        toast("Нажми Play для запуска");
    }

    syncPlay();
    updateProgress();
}

function stop() {
    media.pause();
    media.removeAttribute("src");
    media.load();
    if(url) URL.revokeObjectURL(url);
    url=null;
    index=-1;
    media.style.display="none";
    if($("placeholder")) $("placeholder").style.display="grid";
    screen?.classList.remove("video-active","controls-hidden","fake-fullscreen");
    document.body.classList.remove("lmp-fullscreen");
    drawSpectrum();
    syncPlay();
    updateProgress();
}

function togglePlay() {
    if(index<0) {
        const first=visible()[0];
        if(first) playTrack(first.i);
    } else if(media.paused) {
        setupAudio();
        audio?.resume().catch(()=>{});
        media.play().catch(()=>toast("Не удалось запустить"));
    } else media.pause();
}

function next() {
    if(!files.length || index<0) return;
    if(repeat===2) {
        media.currentTime=0;
        media.play();
        return;
    }

    let n=index+1;
    if(shuffle && files.length>1) {
        n=Math.floor(Math.random()*(files.length-1));
        if(n>=index)n++;
    } else if(n>=files.length) {
        if(repeat!==1) return;
        n=0;
    }
    playTrack(n);
}

function previous() {
    if(index<0) return;
    if(media.currentTime>3) {
        media.currentTime=0;
        return;
    }
    playTrack(index>0?index-1:(repeat===1?files.length-1:0));
}

media.addEventListener("play",()=>{
    syncPlay();
    drawSpectrum();
});
media.addEventListener("pause",()=>{
    syncPlay();
    drawSpectrum();
});
media.addEventListener("ended",()=>{
    if(repeat===2) {
        media.currentTime=0;
        media.play();
    } else next();
});

on("playButton","click",togglePlay);
on("expandedPlayButton","click",togglePlay);
on("expandedPlay","click",togglePlay);
on("videoPlayButton","click",togglePlay);

["nextButton","expandedNextButton"].forEach(id=>on(id,"click",next));
["prevButton","previousButton","expandedPrevButton"].forEach(id=>on(id,"click",previous));

function toggleShuffle() {
    shuffle=!shuffle;
    ["shuffleButton","expandedShuffleButton"].forEach(id=>
        $(id)?.classList.toggle("enabled",shuffle));
}

function toggleRepeat() {
    repeat=(repeat+1)%3;
    ["repeatButton","expandedRepeatButton"].forEach(id=>{
        if($(id)) {
            $(id).textContent=repeat===2?"↻¹":"↻";
            $(id).classList.toggle("enabled",repeat!==0);
        }
    });
}

on("shuffleButton","click",toggleShuffle);
on("expandedShuffleButton","click",toggleShuffle);
on("repeatButton","click",toggleRepeat);
on("expandedRepeatButton","click",toggleRepeat);

// ПОЛЗУНКИ ПРОГРЕССА

function progressValue(id,value) {
    const el=$(id);
    if(el) el.value=value;
}

function updateProgress() {
    const d=Number.isFinite(media.duration)?media.duration:0;
    const t=Number.isFinite(media.currentTime)?media.currentTime:0;
    const v=d?t/d*1000:0;

    ["progress","expandedProgress","videoSeek"].forEach(id=>progressValue(id,v));
    ["currentTime","expandedCurrentTime","videoCurrentTime"].forEach(id=>set(id,fmt(t)));
    ["duration","expandedDuration","videoDuration"].forEach(id=>set(id,fmt(d)));
}

["timeupdate","loadedmetadata","durationchange","seeked","emptied"]
    .forEach(e=>media.addEventListener(e,updateProgress));

["progress","expandedProgress","videoSeek"].forEach(id=>{
    on(id,"input",e=>{
        const d=media.duration;
        if(Number.isFinite(d)&&d>0) {
            media.currentTime=Number(e.target.value)/1000*d;
            ["progress","expandedProgress","videoSeek"].forEach(other=>
                progressValue(other,e.target.value));
            set("currentTime",fmt(media.currentTime));
            set("expandedCurrentTime",fmt(media.currentTime));
        }
    });
});

// ГРОМКОСТЬ

function volumeValue(id,v) {
    const el=$(id);
    if(el) el.value=el.max>1?v*el.max:v;
}

function setVolume(v) {
    media.volume=Math.max(0,Math.min(1,+v));
    media.muted=false;
    ["volume","expandedVolume","videoVolume"].forEach(id=>
        volumeValue(id,media.volume));
    set("volumeButton",media.volume===0?"🔇":"🔊");
    set("videoVolumeButton",media.volume===0?"🔇":"🔊");
}

["volume","expandedVolume","videoVolume"].forEach(id=>on(id,"input",e=>{
    const el=e.target;
    setVolume(el.max>1?el.value/el.max:el.value);
}));

["volumeButton","muteButton","videoVolumeButton"].forEach(id=>on(id,"click",()=>{
    media.muted=!media.muted;
    set("volumeButton",media.muted?"🔇":"🔊");
    set("muteButton",media.muted?"🔇":"🔊");
    set("videoVolumeButton",media.muted?"🔇":"🔊");
}));

// ВИДЕО: СКОРОСТЬ И FULLSCREEN

function changeSpeed() {
    const values=[.5,.75,1,1.25,1.5,2];
    speed=(values.indexOf(media.playbackRate)+1)%values.length;
    media.playbackRate=values[speed];
    set("videoSpeedButton",media.playbackRate+"×");
}
on("videoSpeedButton","click",changeSpeed);

function fullscreen() {
    if(document.fullscreenElement) document.exitFullscreen?.();
    else if(screen?.requestFullscreen) screen.requestFullscreen().catch(fakeFullscreen);
    else fakeFullscreen();
}

function fakeFullscreen() {
    screen?.classList.toggle("fake-fullscreen");
    document.body.classList.toggle("lmp-fullscreen");
}

on("fullscreenButton","click",fullscreen);
on("screenFullscreenButton","click",fullscreen);

document.addEventListener("fullscreenchange",()=>{
    screen?.classList.toggle("real-fullscreen",!!document.fullscreenElement);
});

// РАСШИРЕННЫЙ ПЛЕЕР

on("nowPlayingButton","click",()=> $("playerOverlay")?.classList.add("open"));
on("closePlayer","click",()=> $("playerOverlay")?.classList.remove("open"));
on("playerOverlay","click",e=>{
    if(e.target===$("playerOverlay"))
        $("playerOverlay").classList.remove("open");
});

// НАВИГАЦИЯ

document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>{
    filter=b.dataset.page||"all";
    document.querySelectorAll(".nav-item").forEach(x=>
        x.classList.toggle("active",x===b));
    set("pageTitle",b.textContent.trim());
    render();
    $("sidebar")?.classList.remove("open");
    $("menuBackdrop")?.classList.remove("visible");
}));

on("searchInput","input",render);

window.listMode=false;
on("gridButton","click",()=>{
    window.listMode=false;
    render();
});
on("listButton","click",()=>{
    window.listMode=true;
    render();
});

// ТЕМА И МЕНЮ

on("themeButton","click",()=>{
    const light=document.body.classList.toggle("light-theme");
    localStorage.setItem("lmpTheme",light?"light":"dark");
});

if(localStorage.getItem("lmpTheme")==="light")
    document.body.classList.add("light-theme");

on("menuButton","click",()=>{
    $("sidebar")?.classList.add("open");
    $("menuBackdrop")?.classList.add("visible");
});

function closeMenu() {
    $("sidebar")?.classList.remove("open");
    $("menuBackdrop")?.classList.remove("visible");
}

on("menuClose","click",closeMenu);
on("menuBackdrop","click",closeMenu);

// ПЕРЕТАСКИВАНИЕ И КЛАВИАТУРА

document.addEventListener("dragover",e=>e.preventDefault());
document.addEventListener("drop",e=>{
    e.preventDefault();
    if(e.dataTransfer?.files?.length) addDropped(e.dataTransfer.files);
});

async function addDropped(list) {
    for(const file of list) {
        if(!audioFile(file)&&!video(file)) continue;
        if(files.some(f=>f.name===file.name&&f.size===file.size&&
            f.lastModified===file.lastModified)) continue;

        const f={
            id:id(),file,name:file.name,type:file.type,
            size:file.size,lastModified:file.lastModified,
            added:Date.now(),favorite:false,lastPlayed:0,
            meta:null,cover:null
        };
        files.unshift(f);
        await save(f);
        tags(f);
    }
    render();
}

document.addEventListener("keydown",e=>{
    if(e.key==="Escape") {
        closeMenu();
        $("playerOverlay")?.classList.remove("open");
        if(screen?.classList.contains("fake-fullscreen")) fakeFullscreen();
    }

    if(e.code==="Space"&&
        !["INPUT","TEXTAREA","BUTTON"].includes(document.activeElement.tagName)) {
        e.preventDefault();
        togglePlay();
    }

    if(e.altKey&&e.key==="ArrowRight") next();
    if(e.altKey&&e.key==="ArrowLeft") previous();
});

// СТАРТ

media.volume=1;
setVolume(1);
updateProgress();
render();
init();

console.log("LMP 2.4 ready");
