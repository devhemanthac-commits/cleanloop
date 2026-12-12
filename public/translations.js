import {kannadaDictionary,kannadaPatterns} from './kannada.js';
import {hindiDictionary,hindiPatterns} from './hindi.js';
import {marathiDictionary,marathiPatterns} from './marathi.js';
import {gujaratiDictionary,gujaratiPatterns} from './gujarati.js';
import {bengaliDictionary,bengaliPatterns} from './bengali.js';
import {registerLocale,normalizeLanguage,translateCopy,translateError,translationCatalog} from './locale-core.js';
registerLocale('kn',kannadaDictionary(),kannadaPatterns());
registerLocale('hi',hindiDictionary(),hindiPatterns());
registerLocale('mr',marathiDictionary(),marathiPatterns());
registerLocale('gu',gujaratiDictionary(),gujaratiPatterns());
registerLocale('bn',bengaliDictionary(),bengaliPatterns());
export function serverLanguage(lang){return normalizeLanguage(lang);}
export function serverCopy(text,lang){return translateCopy(text,lang);}
export function serverError(text,lang){return translateError(text,lang);}
export function serverCatalog(lang){return translationCatalog(lang);}
