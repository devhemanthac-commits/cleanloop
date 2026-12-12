const supported=['en','kn','hi','mr','gu','bn'];
const catalogs=new Map();
// Cross-cutting UI terms kept together so variable values can stay in their own text nodes.
const extra={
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
