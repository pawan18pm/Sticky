// Curve space: s = metres north along the bank, y = up, z = metres towards the river (0 = waterline).
// The bank is a true circular arc, concave towards the river, so the mapping is exact both ways.
export const R = 850, H0 = -20 * Math.PI / 180;
export const heading = s => H0 + s / R;
export function toWorld(s, y, z, out = [0, 0, 0]) {
  const h = H0 + s / R, r = R - z;
  out[0] = -r * Math.cos(h); out[1] = y; out[2] = -r * Math.sin(h); return out;
}
export function dirWorld(s, x, y, z, out = [0, 0, 0]) {
  const h = H0 + s / R, c = Math.cos(h), n = Math.sin(h);
  out[0] = x * n + z * c; out[1] = y; out[2] = -x * c + z * n; return out;
}
export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.r = (a, b) => a + (b - a) * f(); f.i = (a, b) => Math.floor(a + (b - a + 1) * f());
  f.pick = a => a[Math.floor(f() * a.length)]; f.p = x => f() < x; return f;
}
// [English, Hindi, width m, landmark key]
const G = [
['Assi Ghat','अस्सी घाट',52,'assi'],['Ganga Mahal Ghat','गंगा महल घाट'],['Rewa Ghat','रीवा घाट'],['Tulsi Ghat','तुलसी घाट'],['Bhadaini Ghat','भदैनी घाट'],['Janaki Ghat','जानकी घाट'],['Anandamayi Ghat','आनन्दमयी घाट'],['Vachchharaj Ghat','वच्छराज घाट'],['Jain Ghat','जैन घाट'],['Nishad Ghat','निषाद घाट'],['Prabhu Ghat','प्रभु घाट'],['Panchkot Ghat','पंचकोट घाट'],
['Chet Singh Ghat','चेत सिंह घाट',46,'chet'],['Niranjani Ghat','निरंजनी घाट'],['Mahanirvani Ghat','महानिर्वाणी घाट'],['Shivala Ghat','शिवाला घाट'],['Gulariya Ghat','गुलरिया घाट'],['Dandi Ghat','दण्डी घाट'],['Hanuman Ghat','हनुमान घाट'],['Prachin Hanuman Ghat','प्राचीन हनुमान घाट'],['Karnataka Ghat','कर्नाटक घाट'],
['Harishchandra Ghat','हरिश्चन्द्र घाट',28,'harish'],['Lali Ghat','लाली घाट'],['Vijayanagaram Ghat','विजयनगरम् घाट'],
['Kedar Ghat','केदार घाट',32,'kedar'],['Chauki Ghat','चौकी घाट'],['Kshemeshwar Ghat','क्षेमेश्वर घाट'],['Mansarovar Ghat','मानसरोवर घाट'],['Narad Ghat','नारद घाट'],['Raja Ghat','राजा घाट'],['Khori Ghat','खोरी घाट'],['Pandey Ghat','पाण्डेय घाट'],['Sarveshwar Ghat','सर्वेश्वर घाट'],['Digpatia Ghat','दिग्पतिया घाट'],['Chausatthi Ghat','चौसट्ठी घाट'],['Rana Mahal Ghat','राणा महल घाट'],
['Darbhanga Ghat','दरभंगा घाट',38,'darb'],['Munshi Ghat','मुंशी घाट'],['Ahilyabai Ghat','अहिल्याबाई घाट'],['Shitala Ghat','शीतला घाट'],
['Dashashwamedh Ghat','दशाश्वमेध घाट',60,'dash'],['Prayag Ghat','प्रयाग घाट'],['Rajendra Prasad Ghat','राजेन्द्र प्रसाद घाट'],
['Man Mandir Ghat','मान मन्दिर घाट',32,'man'],['Tripura Bhairavi Ghat','त्रिपुरा भैरवी घाट'],['Mir Ghat','मीर घाट'],['Phuta Ghat','फूटा घाट'],['Nepali Ghat','नेपाली घाट'],['Lalita Ghat','ललिता घाट'],['Bauli Ghat','बावली घाट'],['Jalasen Ghat','जलासेन घाट'],['Khirki Ghat','खिड़की घाट'],
['Manikarnika Ghat','मणिकर्णिका घाट',36,'mani'],['Bajirao Ghat','बाजीराव घाट'],
['Scindia Ghat','सिंधिया घाट',38,'scin'],['Sankatha Ghat','संकठा घाट'],['Ganga Mahal Ghat II','गंगा महल घाट'],['Bhonsale Ghat','भोंसले घाट'],['Naya Ghat','नया घाट'],['Ganesh Ghat','गणेश घाट'],['Mehta Ghat','मेहता घाट'],['Ram Ghat','राम घाट'],['Jatar Ghat','जटार घाट'],['Gwalior Ghat','ग्वालियर घाट'],['Mangala Gauri Ghat','मंगला गौरी घाट'],['Venimadhav Ghat','वेणीमाधव घाट'],
['Panchganga Ghat','पंचगंगा घाट',38,'panch'],['Durga Ghat','दुर्गा घाट'],['Brahma Ghat','ब्रह्मा घाट'],['Bundi Parkota Ghat','बूँदी परकोटा घाट'],['Adi Shitala Ghat','आदि शीतला घाट'],['Lal Ghat','लाल घाट'],['Hanumangarhi Ghat','हनुमानगढ़ी घाट'],['Gai Ghat','गाय घाट'],['Badrinarayan Ghat','बद्रीनारायण घाट'],['Trilochan Ghat','त्रिलोचन घाट'],['Gola Ghat','गोला घाट'],['Nandu Ghat','नन्दू घाट'],['Sakka Ghat','सक्का घाट'],['Telianala Ghat','तेलियानाला घाट'],['Naya Ghat II','नया घाट'],['Prahlad Ghat','प्रह्लाद घाट'],['Rajghat','राजघाट'],
['Namo Ghat','नमो घाट',80,'namo']];
const wr = rng(84);
let acc = 0;
export const GHATS = G.map((g, i) => { const w = g[2] || wr.r(6.6, 8.6); const o = { i, en: g[0], hi: g[1], w, key: g[3] || null, s0: acc, s1: acc + w, s: acc + w / 2 }; acc += w; return o; });
export const L = acc;
export const LM = Object.fromEntries(GHATS.filter(g => g.key).map(g => [g.key, g]));
if (GHATS.length !== 84) throw new Error('expected 84 ghats, have ' + GHATS.length);
