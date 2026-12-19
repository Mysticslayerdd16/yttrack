// YTTrack content script - runs on YouTube pages


const MUSIC_KEYWORDS = ['lyrics', 'official audio', 'official music video', 'ft.', 'feat.', 'prod.', 'remix', 'music video', 'audio only', '(official)', 'vevo'];
const MUSIC_CHANNELS = ['vevo', '- topic', 'records', 'music', 'entertainment'];
const NON_MUSIC_KEYWORDS = ['podcast', 'interview', 'tutorial', 'how to', 'review', 'vlog', 'stream', 'gaming', 'reaction', 'unboxing', 'shorts'];

const GENRE_MAP = {
  'drake': 'Hip-Hop', 'kendrick': 'Hip-Hop', 'travis scott': 'Hip-Hop', 'j. cole': 'Hip-Hop', 'kanye': 'Hip-Hop',
  'taylor swift': 'Pop', 'ariana grande': 'Pop', 'dua lipa': 'Pop', 'billie eilish': 'Pop', 'weeknd': 'Pop',
  'ed sheeran': 'Pop', 'harry styles': 'Pop', 'olivia rodrigo': 'Pop',
  'bad bunny': 'Latin', 'j balvin': 'Latin',
  'eminem': 'Hip-Hop', 'post malone': 'Hip-Hop',
  'sza': 'R&B', 'frank ocean': 'R&B', 'the-dream': 'R&B',
  'metallica': 'Rock', 'imagine dragons': 'Rock', 'arctic monkeys': 'Alternative',
  'lo-fi': 'Lo-fi', 'lofi': 'Lo-fi', 'chill': 'Lo-fi',
  'classical': 'Classical', 'beethoven': 'Classical', 'mozart': 'Classical',
};

let lastTrackedUrl = '';
let lastTrackedTitle = '';
let checkInterval = null;

function isOnYouTubeMusic() {
  return window.location.hostname === 'music.youtube.com';
}

function getVideoId() {
  const params = new URLSearchParams(window.location.search);
  return params.get('v');
}

function getPlaybackVideo(){
  const videos=Array.from(document.querySelectorAll('video'));
  return videos.find(v=>!v.paused&&!v.ended&&v.readyState>=1)||videos.find(v=>!v.paused&&!v.ended)||videos[0]||null;
}
function getDuration() {
  const video = getPlaybackVideo();
  return video ? video.duration : 0;
}

function isLikelySong(title, channel, duration) {
  if (!title) return false;

  const titleLow = title.toLowerCase();
  const channelLow = (channel || '').toLowerCase();

  // Strong signals it IS a song
  if (isOnYouTubeMusic()) return true;
  if (channelLow.includes('- topic')) return true;
  if (channelLow.includes('vevo')) return true;
  if (MUSIC_KEYWORDS.some(k => titleLow.includes(k))) return true;

  // Strong signals it is NOT a song
  if (NON_MUSIC_KEYWORDS.some(k => titleLow.includes(k))) return false;

  // Duration heuristic: songs are usually 45s - 60 minutes
  if (duration > 0 && (duration < 45 || duration > 3600)) return false;

  // Channel name check
  if (MUSIC_CHANNELS.some(k => channelLow.includes(k))) return true;

  return false;
}

function guessGenre(title, channel) {
  const combined = (title + ' ' + channel).toLowerCase();
  for (const [keyword, genre] of Object.entries(GENRE_MAP)) {
    if (combined.includes(keyword)) return genre;
  }
  if (combined.includes('- topic')) return 'Pop';
  return 'Other';
}

function getVideoInfo() {
  // Title
  let title = document.querySelector('h1.ytd-video-primary-info-renderer yt-formatted-string')?.textContent?.trim()
    || document.querySelector('ytd-video-primary-info-renderer h1')?.textContent?.trim()
    || document.querySelector('.title.style-scope.ytd-video-primary-info-renderer')?.textContent?.trim()
    || document.title.replace(' - YouTube', '').trim();

  // Channel
  let channel = document.querySelector('#channel-name a')?.textContent?.trim()
    || document.querySelector('ytd-channel-name a')?.textContent?.trim()
    || document.querySelector('.ytd-channel-name')?.textContent?.trim()
    || '';

  // YouTube Music selectors
  if (isOnYouTubeMusic()) {
    title = document.querySelector('.title.ytmusic-player-bar')?.textContent?.trim() || title;
    channel = document.querySelector('.byline.ytmusic-player-bar a')?.textContent?.trim() || channel;
  }

  const duration = getDuration();
  const videoId = getVideoId();
  const ytUrl = `https://www.youtube.com/watch?v=${videoId}`;

  return { title, channel, duration, videoId, ytUrl };
}

let trackingStatus='Content script loaded; waiting for playback.';
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
 if(msg?.type==='YTTRACK_DIAGNOSTICS' && sender.id===chrome.runtime.id){
  respond({message:trackingStatus}); 
 }
});
let pendingPlay = null;
let sending = false;
async function trackSong(info,currentKey) {
 if(sending)return;
 trackingStatus='Song detected; sending event to extension.';
 if(!pendingPlay || pendingPlay.key!==currentKey) {
  pendingPlay={key:currentKey,event:{
   p_event_id:crypto.randomUUID(),p_video_id:info.videoId,p_title:info.title.slice(0,500),
   p_channel:(info.channel||'').slice(0,500),p_genre:guessGenre(info.title,info.channel),
   p_played_at:new Date().toISOString()
  }};
 }
 const delivery=pendingPlay;
 sending=true;
 try {
  const reply=await chrome.runtime.sendMessage({type:'PLAY_EVENT',event:delivery.event});
  if(reply?.accepted){
   trackingStatus='Play accepted by local queue; check pending synchronization.';
   lastTrackedTitle=currentKey;lastTrackedUrl=window.location.href;
   if(pendingPlay===delivery)pendingPlay=null;
  }else if(reply?.reason==='Sign in first' && pendingPlay===delivery){
   // Do not retain listening data captured while signed out.
   pendingPlay=null;
   trackingStatus='Extension reports signed out. Sign in with Google.';
  }else{
   trackingStatus='Event rejected: '+(reply?.reason||'No response from service worker');
  }
 } catch(e) { trackingStatus='Could not reach service worker: '+(e?.message||'Unknown error'); /* Retry same ID. */ }
 finally { sending=false; }
}

function checkAndTrack() {
  const videoId = getVideoId();
  if (!videoId) {trackingStatus='No video ID in URL. Open an individual song (watch?v=…).';return;}

  const video = getPlaybackVideo();
  if (!video) {trackingStatus='No video player detected.';return;}
  if(video.paused||video.ended){trackingStatus='Player is paused or ended.';return;}

  const info = getVideoInfo();
  if (!info.title) {trackingStatus='Waiting for song title.';return;}

  // Deduplicate: only track if URL or title changed
  const currentKey = `${videoId}_${info.title}`;
  if (currentKey === lastTrackedTitle) {trackingStatus='Current playback already accepted by extension.';return;}

  // Wait until we have duration info
  if (!Number.isFinite(info.duration)||info.duration<=0) {trackingStatus='Waiting for valid media duration.';return;}

  if (!isLikelySong(info.title, info.channel, info.duration)) {trackingStatus='Playback not classified as music. Try YouTube Music.';return;}

  trackSong(info,currentKey);
}

function startTracking() {
  if (checkInterval) clearInterval(checkInterval);
  checkInterval = setInterval(checkAndTrack, 5000);
  // Also check immediately after a short delay (page load)
  setTimeout(checkAndTrack, 3000);
}

// Watch for YouTube's SPA navigation
let lastHref = window.location.href;
const observer = new MutationObserver(() => {
  if (window.location.href !== lastHref) {
    lastHref = window.location.href;
    lastTrackedTitle = '';
    setTimeout(checkAndTrack, 4000);
  }
});
observer.observe(document.body, { childList: true, subtree: true });

// Initial start
startTracking();
