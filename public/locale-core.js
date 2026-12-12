const supported=['en','kn','hi','mr','gu','bn'];
const catalogs=new Map();
// Cross-cutting UI terms kept together so variable values can stay in their own text nodes.
const extra={
 'Live camera preview':['ಕ್ಯಾಮೆರಾದ ನೇರ ಮುನ್ನೋಟ','कैमरे का लाइव पूर्वावलोकन','कॅमेऱ्याचे थेट पूर्वदृश्य','કૅમેરાનું લાઇવ પૂર્વાવલોકન','ক্যামেরার লাইভ প্রিভিউ'],
 'Capture photo':['ಚಿತ್ರ ಸೆರೆಹಿಡಿಯಿರಿ','फ़ोटो खींचें','फोटो काढा','ફોટો લો','ছবি তুলুন'],
 'Close camera':['ಕ್ಯಾಮೆರಾ ಮುಚ್ಚಿ','कैमरा बंद करें','कॅमेरा बंद करा','કૅમેરો બંધ કરો','ক্যামেরা বন্ধ করুন'],
 'Allow camera access when your browser asks.':['ಬ್ರೌಸರ್ ಕೇಳಿದಾಗ ಕ್ಯಾಮೆರಾಗೆ ಅನುಮತಿ ನೀಡಿ.','ब्राउज़र के पूछने पर कैमरे की अनुमति दें।','ब्राउझरने विचारल्यावर कॅमेऱ्याला परवानगी द्या.','બ્રાઉઝર પૂછે ત્યારે કૅમેરાની પરવાનગી આપો.','ব্রাউজার চাইলে ক্যামেরার অনুমতি দিন।'],
 'Camera ready. Take a photo when you are ready.':['ಕ್ಯಾಮೆರಾ ಸಿದ್ಧವಾಗಿದೆ. ನೀವು ಸಿದ್ಧರಾದಾಗ ಚಿತ್ರ ಸೆರೆಹಿಡಿಯಿರಿ.','कैमरा तैयार है। तैयार होने पर फ़ोटो खींचें।','कॅमेरा तयार आहे. तयार झाल्यावर फोटो काढा.','કૅમેરો તૈયાર છે. તૈયાર હો ત્યારે ફોટો લો.','ক্যামেরা প্রস্তুত। তৈরি হলে ছবি তুলুন।'],
 'No camera is available. You can choose a photo instead.':['ಕ್ಯಾಮೆರಾ ಲಭ್ಯವಿಲ್ಲ. ಬದಲಾಗಿ ಚಿತ್ರ ಆಯ್ಕೆಮಾಡಬಹುದು.','कैमरा उपलब्ध नहीं है। इसकी जगह कोई फ़ोटो चुनें।','कॅमेरा उपलब्ध नाही. त्याऐवजी फोटो निवडा.','કૅમેરો ઉપલબ્ધ નથી. તેના બદલે ફોટો પસંદ કરો.','ক্যামেরা পাওয়া যাচ্ছে না। এর বদলে কোনও ছবি বেছে নিন।'],
 'Camera access is blocked. Allow it in your browser or choose a photo.':['ಕ್ಯಾಮೆರಾ ಪ್ರವೇಶ ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ. ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ಚಿತ್ರ ಆಯ್ಕೆಮಾಡಿ.','कैमरे की अनुमति बंद है। ब्राउज़र में अनुमति दें या फ़ोटो चुनें।','कॅमेऱ्याला परवानगी नाही. ब्राउझरमध्ये परवानगी द्या किंवा फोटो निवडा.','કૅમેરાની પરવાનગી બંધ છે. બ્રાઉઝરમાં પરવાનગી આપો અથવા ફોટો પસંદ કરો.','ক্যামেরার অনুমতি বন্ধ। ব্রাউজারে অনুমতি দিন অথবা কোনও ছবি বেছে নিন।'],
 'The camera could not start. Close other camera apps or choose a photo.':['ಕ್ಯಾಮೆರಾ ಪ್ರಾರಂಭವಾಗಲಿಲ್ಲ. ಬೇರೆ ಕ್ಯಾಮೆರಾ ಆ್ಯಪ್‌ಗಳನ್ನು ಮುಚ್ಚಿ ಅಥವಾ ಚಿತ್ರ ಆಯ್ಕೆಮಾಡಿ.','कैमरा शुरू नहीं हो सका। कैमरा इस्तेमाल कर रहे दूसरे ऐप बंद करें या फ़ोटो चुनें।','कॅमेरा सुरू झाला नाही. इतर कॅमेरा अ‍ॅप्स बंद करा किंवा फोटो निवडा.','કૅમેરો શરૂ થઈ શક્યો નહીં. અન્ય કૅમેરા એપ બંધ કરો અથવા ફોટો પસંદ કરો.','ক্যামেরা চালু করা যায়নি। অন্য ক্যামেরা অ্যাপ বন্ধ করুন অথবা কোনও ছবি বেছে নিন।'],
 'Could not capture a photo. Try again or choose a photo.':['ಚಿತ್ರ ಸೆರೆಹಿಡಿಯಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಚಿತ್ರ ಆಯ್ಕೆಮಾಡಿ.','फ़ोटो नहीं खींच सके। फिर कोशिश करें या फ़ोटो चुनें।','फोटो काढता आला नाही. पुन्हा प्रयत्न करा किंवा फोटो निवडा.','ફોટો લઈ શકાયો નહીં. ફરી પ્રયાસ કરો અથવા ફોટો પસંદ કરો.','ছবি তোলা যায়নি। আবার চেষ্টা করুন অথবা কোনও ছবি বেছে নিন।'],
 'Screening:':['ಚಿತ್ರ ತಪಾಸಣೆ:','फ़ोटो जाँच:','छायाचित्र तपासणी:','ફોટોની ચકાસણી:','ছবি যাচাই:'],
 'admin confirmed':['ನಿರ್ವಾಹಕರು ದೃಢೀಕರಿಸಿದ್ದಾರೆ','प्रशासक ने पुष्टि की','प्रशासकाने पुष्टी केली','સંચાલકે પુષ્ટિ કરી','প্রশাসক নিশ্চিত করেছেন'],
 'merged':['ಒಗ್ಗೂಡಿಸಲಾಗಿದೆ','मिला दिया गया','एकत्र केले','જોડવામાં આવી','একত্র করা হয়েছে'],
 'rejected':['ತಿರಸ್ಕರಿಸಲಾಗಿದೆ','अस्वीकृत','नामंजूर','નકારવામાં આવી','প্রত্যাখ্যাত'],
 'A required field is missing.':['ಅಗತ್ಯ ಮಾಹಿತಿಯನ್ನು ನಮೂದಿಸಿ.','ज़रूरी जानकारी भरें।','आवश्यक माहिती भरा.','જરૂરી માહિતી ભરો.','প্রয়োজনীয় তথ্য লিখুন।'],
 'Enter a valid email address.':['ಮಾನ್ಯ ಇಮೇಲ್ ವಿಳಾಸ ನಮೂದಿಸಿ.','मान्य ईमेल पता दर्ज करें।','वैध ईमेल पत्ता भरा.','માન્ય ઈમેઇલ સરનામું દાખલ કરો.','সঠিক ইমেল ঠিকানা লিখুন।'],
 'Enter a value in the allowed range.':['ಅನುಮತಿಸಿದ ಮಿತಿಯಲ್ಲಿರುವ ಮೌಲ್ಯ ನಮೂದಿಸಿ.','अनुमत सीमा में मान दर्ज करें।','परवानगी दिलेल्या मर्यादेतील मूल्य भरा.','મંજૂર મર્યાદામાં મૂલ્ય દાખલ કરો.','অনুমোদিত সীমার মধ্যে মান লিখুন।'],
 'Check the highlighted field.':['ಗುರುತಿಸಿದ ಜಾಗವನ್ನು ಪರಿಶೀಲಿಸಿ.','चिह्नित फ़ील्ड जाँचें।','दर्शवलेले क्षेत्र तपासा.','દર્શાવેલું ક્ષેત્ર તપાસો.','চিহ্নিত ঘরটি পরীক্ষা করুন।'],
};
export function registerLocale(lang,dictionary,patterns){
 if(normalizeLanguage(lang)==='en')return;
 const index=supported.indexOf(lang)-1, merged=new Map(dictionary);
 for(const [key,values] of Object.entries(extra))merged.set(key,values[index]);
 // Coverage is rounded to one decimal by the planner. Match both whole and decimal percentages.
 const localizedPatterns=patterns.map(([re,fn])=>[
  re.source.includes('% modeled coverage')?new RegExp(re.source.replace(String.raw`(\d+)% modeled coverage`,String.raw`([\d.]+)% modeled coverage`),re.flags):re,fn
 ]);
 catalogs.set(lang,{dictionary:merged,patterns:localizedPatterns});
}
const normalize=s=>s.trim().replace(/\s+/g,' ');
const fallbackKey='This action could not be completed. Please try again.';
export function normalizeLanguage(lang){
 return supported.includes(lang)?lang:'en';
}
export function supportedLanguages(){return [...supported];}
export function translationCatalog(lang){return catalogs.get(normalizeLanguage(lang))?.dictionary??null;}
export function translateCopy(s,lang='en'){
 const catalog=catalogs.get(normalizeLanguage(lang));
 if(typeof s!=='string'||!catalog)return s;
 const k=normalize(s);
 if(catalog.dictionary.has(k))return s.replace(/\S(?:[\s\S]*\S)?/,()=>catalog.dictionary.get(k));
 for(const [re,fn] of catalog.patterns)if(re.test(k))return s.replace(/\S(?:[\s\S]*\S)?/,()=>k.replace(re,fn));
 return s;
}
export function translateError(message,lang='en'){
 const translated=translateCopy(message,lang);
 return normalizeLanguage(lang)!=='en'&&typeof message==='string'&&message.trim()&&translated===message
  ?translateCopy(fallbackKey,lang):translated;
}
