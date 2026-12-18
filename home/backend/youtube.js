// YouTube search for the Music widget, without an API key: read the results page's
// ytInitialData and keep the plain videos (no shorts, playlists or live streams).
async function ytSearch(query) {
  const res = await fetch('https://www.youtube.com/results?search_query=' + encodeURIComponent(query) + '&sp=EgIQAQ%253D%253D', {
    headers: { 'Accept-Language': 'en-US,en;q=0.9', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' },
  });
  const html = await res.text();
  const m = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/) || html.match(/ytInitialData"\]\s*=\s*(\{[\s\S]*?\});/);
  if (!m) return [];
  const out = [];
  const walk = o => {
    if (!o || typeof o !== 'object' || out.length >= 20) return;
    if (o.videoRenderer && o.videoRenderer.videoId) {
      const v = o.videoRenderer;
      if (!v.lengthText) return; // live streams have no length
      const thumbs = (v.thumbnail && v.thumbnail.thumbnails) || [];
      out.push({
        id: v.videoId,
        title: (v.title && v.title.runs || []).map(r => r.text).join('') || 'Untitled',
        channel: (v.ownerText && v.ownerText.runs && v.ownerText.runs[0].text) || '',
        duration: v.lengthText.simpleText || '',
        thumb: (thumbs[0] || {}).url || `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`,
      });
      return;
    }
    for (const k in o) walk(o[k]);
  };
  try { walk(JSON.parse(m[1])); } catch (e) { return []; }
  return out;
}
module.exports = { ytSearch };
