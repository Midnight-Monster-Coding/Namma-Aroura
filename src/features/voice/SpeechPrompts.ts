import type { Language, LandUnit, MachineryType, Operation, Urgency } from '../../types/request'
import { machineryLabel, operationLabel, urgencyLabel } from '../../data/machineryCategories'
import { formatDate } from '../../utils/dateUtils'

export interface Prompts {
  language: string
  village: string; villageEx: string
  villageConfirm: (raw: string) => string
  villagePick: (names: string) => string
  villageNone: string
  villageList: string
  machinery: string; machineryEx: string
  operation: string; operationEx: string
  land: string; landEx: string
  landUnit: (n: number) => string
  landNeedsArea: (u: LandUnit) => string
  date: string; dateEx: string
  dateNoMonth: string
  urgency: string; urgencyEx: string
  budget: string; budgetEx: string
  name: string; nameEx: string
  confirmQ: string
  editSelect: string
  retryIntro: string
  useButtons: string
  noInput: string
  pastDate: string
  tooFar: string
  landInvalid: string
  budgetInvalid: string
  ack: string
  completed: string
  summaryIntro: string
  notSet: string
  skipped: string
  fewDays: (iso: string) => string
  acre: string; hectare: string
  rupees: string
}

export const PROMPTS: Partial<Record<Language, Prompts>> & { 'en-IN': Prompts } = {
  'mr-IN': {
    language: 'नमस्कार! मी Namma Aroura आहे. तुम्हाला कोणत्या भाषेत बोलायचे आहे? मराठी, हिंदी, इंग्रजी, कन्नड किंवा बंगाली?',
    village: 'तुमचे गाव कोणते?', villageEx: 'फक्त गावाचे नाव सांगा.',
    villagePick: (n) => `मला ही गावे सापडली: ${n}. यापैकी तुमचे कोणते? बटण दाबा किंवा "यापैकी नाही" म्हणा.`, villageNone: 'यापैकी नाही', villageList: 'यादीतून गाव निवडा',
    villageConfirm: (r) => `तुम्ही "${r}" म्हणालात. हे गाव आमच्या यादीत सापडले नाही. हेच गाव बरोबर आहे का? हो किंवा नाही म्हणा.`,
    machinery: 'तुम्हाला कोणते शेतीचे यंत्र हवे आहे?', machineryEx: 'जसे की ट्रॅक्टर, रोटावेटर, हार्वेस्टर किंवा फवारणी यंत्र.',
    operation: 'या यंत्राने कोणते काम करायचे आहे?', operationEx: 'जसे की नांगरणी, पेरणी, कापणी किंवा फवारणी.',
    land: 'तुमची जमीन किती आहे? एकर किंवा हेक्टरमध्ये सांगा.', landEx: 'उदाहरणार्थ: दोन एकर.',
    landUnit: (n) => `तुम्ही ${n} सांगितले. हे एकर आहे की हेक्टर?`,
    landNeedsArea: (u) => `किती ${u === 'acre' ? 'एकर' : 'हेक्टर'}? संख्या सांगा.`,
    date: 'तुम्हाला हे यंत्र कधी हवे आहे?', dateEx: 'आज, उद्या, काही दिवसांत किंवा तारीख सांगा. उदाहरणार्थ: २० डिसेंबर.',
    dateNoMonth: 'कोणत्या महिन्याची तारीख? तारीख आणि महिना दोन्ही सांगा.',
    urgency: 'ही गरज तातडीची आहे का? सामान्य, तातडीची किंवा आणीबाणी असे सांगा.', urgencyEx: 'उदाहरणार्थ: तातडीची.',
    budget: 'तुमचे अंदाजे बजेट किती आहे, रुपयांत? माहित नसल्यास "माहित नाही" म्हणा.', budgetEx: 'उदाहरणार्थ: पाच हजार रुपये.',
    name: 'तुमचे नाव सांगा. सांगायचे नसल्यास "नको" म्हणा.', nameEx: 'उदाहरणार्थ: माझे नाव रमेश.',
    confirmQ: 'ही माहिती बरोबर आहे का? हो किंवा नाही म्हणा.',
    editSelect: 'कोणती माहिती बदलायची आहे? गाव, यंत्र, काम, जमीन, तारीख, तातडी, बजेट किंवा नाव.',
    retryIntro: 'माफ करा, मला नीट समजले नाही.',
    useButtons: 'खालील बटणे वापरा किंवा टाईप करा.',
    noInput: 'आवाज ऐकू आला नाही. कृपया पुन्हा बोला.',
    pastDate: 'ही तारीख होऊन गेली आहे. आजची किंवा पुढची तारीख सांगा.',
    tooFar: 'ही तारीख खूप दूरची आहे. एका वर्षाच्या आतील तारीख सांगा.',
    landInvalid: 'जमिनीचे क्षेत्र योग्य वाटत नाही. शून्यापेक्षा जास्त आणि वास्तववादी संख्या सांगा.',
    budgetInvalid: 'रक्कम समजली नाही. रुपयांत रक्कम सांगा, किंवा "माहित नाही" म्हणा.',
    ack: 'ठीक आहे.',
    completed: 'तुमची विनंती Namma Aroura वर नोंदवली आहे. जवळच्या सेवा पुरवठादारांना ही विनंती दिसेल. सेवा मिळेल याची हमी नाही.',
    summaryIntro: 'तुमची विनंती अशी आहे:',
    notSet: 'सांगितले नाही', skipped: 'सांगितले नाही',
    fewDays: (iso) => `काही दिवसांत (${formatDate(iso)} पर्यंत)`,
    acre: 'एकर', hectare: 'हेक्टर', rupees: 'रुपये',
  },
  'hi-IN': {
    language: 'नमस्ते! मैं Namma Aroura हूँ। आप किस भाषा में बात करना चाहेंगे? मराठी, हिंदी, अंग्रेज़ी, कन्नड़ या बंगाली?',
    village: 'आपका गाँव कौन सा है?', villageEx: 'बस गाँव का नाम बोलिए।',
    villagePick: (n) => `मुझे ये गाँव मिले: ${n}। इनमें से आपका कौन सा है? बटन दबाएँ या "इनमें से कोई नहीं" बोलें।`, villageNone: 'इनमें से कोई नहीं', villageList: 'सूची से गाँव चुनें',
    villageConfirm: (r) => `आपने "${r}" कहा। यह गाँव हमारी सूची में नहीं मिला। क्या यही गाँव सही है? हाँ या नहीं बोलिए।`,
    machinery: 'आपको कौन सी कृषि मशीन चाहिए?', machineryEx: 'जैसे ट्रैक्टर, रोटावेटर, हार्वेस्टर या स्प्रेयर।',
    operation: 'इस मशीन से कौन सा काम करना है?', operationEx: 'जैसे जुताई, बुवाई, कटाई या छिड़काव।',
    land: 'आपकी ज़मीन कितनी है? एकड़ या हेक्टेयर में बताइए।', landEx: 'उदाहरण: दो एकड़।',
    landUnit: (n) => `आपने ${n} कहा। यह एकड़ है या हेक्टेयर?`,
    landNeedsArea: (u) => `कितने ${u === 'acre' ? 'एकड़' : 'हेक्टेयर'}? संख्या बताइए।`,
    date: 'आपको यह मशीन कब चाहिए?', dateEx: 'आज, कल, कुछ दिनों में या तारीख बताइए। जैसे: 20 दिसंबर।',
    dateNoMonth: 'किस महीने की तारीख? तारीख और महीना दोनों बताइए।',
    urgency: 'क्या यह ज़रूरत जल्दी की है? सामान्य, जरूरी या आपातकाल बताइए।', urgencyEx: 'उदाहरण: जरूरी।',
    budget: 'आपका अंदाज़न बजट कितना है, रुपयों में? पता न हो तो "पता नहीं" बोलिए।', budgetEx: 'उदाहरण: पाँच हजार रुपये।',
    name: 'अपना नाम बताइए। न बताना हो तो "नहीं" बोलिए।', nameEx: 'उदाहरण: मेरा नाम रमेश है।',
    confirmQ: 'क्या यह जानकारी सही है? हाँ या नहीं बोलिए।',
    editSelect: 'कौन सी जानकारी बदलनी है? गाँव, मशीन, काम, ज़मीन, तारीख, ज़रूरत, बजट या नाम।',
    retryIntro: 'माफ़ कीजिए, मैं समझ नहीं पाया।',
    useButtons: 'नीचे दिए बटन इस्तेमाल करें या टाइप करें।',
    noInput: 'आवाज़ सुनाई नहीं दी। कृपया फिर से बोलिए।',
    pastDate: 'यह तारीख निकल चुकी है। आज या आगे की तारीख बताइए।',
    tooFar: 'यह तारीख बहुत दूर है। एक साल के भीतर की तारीख बताइए।',
    landInvalid: 'ज़मीन का क्षेत्रफल सही नहीं लगता। शून्य से ज़्यादा और वास्तविक संख्या बताइए।',
    budgetInvalid: 'राशि समझ नहीं आई। रुपयों में राशि बताइए, या "पता नहीं" बोलिए।',
    ack: 'ठीक है।',
    completed: 'आपका अनुरोध Namma Aroura पर दर्ज हो गया है। नज़दीकी सेवा प्रदाताओं को यह दिखेगा। सेवा मिलने की गारंटी नहीं है।',
    summaryIntro: 'आपका अनुरोध इस प्रकार है:',
    notSet: 'नहीं बताया', skipped: 'नहीं बताया',
    fewDays: (iso) => `कुछ दिनों में (${formatDate(iso)} तक)`,
    acre: 'एकड़', hectare: 'हेक्टेयर', rupees: 'रुपये',
  },
  'en-IN': {
    language: 'Hello! I am Namma Aroura. Which language would you like to use? Marathi, Hindi, English, Kannada or Bengali?',
    village: 'Which is your village?', villageEx: 'Just say the name of the village.',
    villagePick: (n) => `I found these villages: ${n}. Which one is yours? Tap it, or say "none of these".`, villageNone: 'None of these', villageList: 'Choose the village from a list',
    villageConfirm: (r) => `You said "${r}". I could not find this village in our list. Is that the correct village? Say yes or no.`,
    machinery: 'Which farm machinery do you need?', machineryEx: 'For example: tractor, rotavator, harvester or sprayer.',
    operation: 'What work do you want to do with it?', operationEx: 'For example: ploughing, sowing, harvesting or spraying.',
    land: 'How big is your land? Please say it in acres or hectares.', landEx: 'For example: two acres.',
    landUnit: (n) => `You said ${n}. Is that in acres or hectares?`,
    landNeedsArea: (u) => `How many ${u === 'acre' ? 'acres' : 'hectares'}? Please say the number.`,
    date: 'When do you need the machinery?', dateEx: 'Say today, tomorrow, in a few days, or a date such as 20 December.',
    dateNoMonth: 'Which month is that date in? Please say both the day and the month.',
    urgency: 'Is this urgent? Say normal, urgent or emergency.', urgencyEx: 'For example: urgent.',
    budget: 'What is your approximate budget in rupees? If you do not know, say "I don\'t know".', budgetEx: 'For example: five thousand rupees.',
    name: 'Please tell me your name. If you prefer not to, say "skip".', nameEx: 'For example: my name is Ramesh.',
    confirmQ: 'Is this information correct? Say yes or no.',
    editSelect: 'Which detail do you want to change? Village, machinery, work, land, date, urgency, budget or name.',
    retryIntro: 'Sorry, I did not understand that.',
    useButtons: 'Please use the buttons below or type your answer.',
    noInput: 'I did not hear anything. Please speak again.',
    pastDate: 'That date has already passed. Please give today or a later date.',
    tooFar: 'That date is too far away. Please give a date within the next year.',
    landInvalid: 'That land size does not look right. Please give a realistic number above zero.',
    budgetInvalid: 'I could not understand the amount. Say an amount in rupees, or say "I don\'t know".',
    ack: 'Okay.',
    completed: 'Your request has been recorded on Namma Aroura. Nearby service providers will be able to see it. Service availability is not guaranteed.',
    summaryIntro: 'Your request is:',
    notSet: 'not given', skipped: 'not given',
    fewDays: (iso) => `within a few days (by ${formatDate(iso)})`,
    acre: 'acres', hectare: 'hectares', rupees: 'rupees',
  },
  'kn-IN': {
    language: 'ನಮಸ್ಕಾರ! ನಾನು Namma Aroura. ನೀವು ಯಾವ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಲು ಬಯಸುತ್ತೀರಿ? ಕನ್ನಡ, ಬಂಗಾಳಿ, ಮರಾಠಿ, ಹಿಂದಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್?',
    village: 'ನಿಮ್ಮ ಊರು ಯಾವುದು?', villageEx: 'ಊರಿನ ಹೆಸರನ್ನು ಮಾತ್ರ ಹೇಳಿ.',
    villagePick: (n) => `ನನಗೆ ಈ ಊರುಗಳು ಸಿಕ್ಕಿವೆ: ${n}. ಇವುಗಳಲ್ಲಿ ನಿಮ್ಮದು ಯಾವುದು? ಬಟನ್ ಒತ್ತಿ ಅಥವಾ "ಇವುಗಳಲ್ಲಿ ಯಾವುದೂ ಅಲ್ಲ" ಎಂದು ಹೇಳಿ.`, villageNone: 'ಇವುಗಳಲ್ಲಿ ಯಾವುದೂ ಅಲ್ಲ', villageList: 'ಪಟ್ಟಿಯಿಂದ ಊರು ಆಯ್ಕೆಮಾಡಿ',
    villageConfirm: (r) => `ನೀವು "${r}" ಎಂದಿರಿ. ಈ ಊರು ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿ ಸಿಗಲಿಲ್ಲ. ಇದೇ ಊರು ಸರಿಯೇ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ.`,
    machinery: 'ನಿಮಗೆ ಯಾವ ಕೃಷಿ ಯಂತ್ರ ಬೇಕು?', machineryEx: 'ಉದಾಹರಣೆ: ಟ್ರ್ಯಾಕ್ಟರ್, ರೋಟಾವೇಟರ್, ಹಾರ್ವೆಸ್ಟರ್ ಅಥವಾ ಸಿಂಪರಣೆ ಯಂತ್ರ.',
    operation: 'ಈ ಯಂತ್ರದಿಂದ ಯಾವ ಕೆಲಸ ಮಾಡಬೇಕು?', operationEx: 'ಉದಾಹರಣೆ: ಉಳುಮೆ, ಬಿತ್ತನೆ, ಕೊಯ್ಲು ಅಥವಾ ಸಿಂಪರಣೆ.',
    land: 'ನಿಮ್ಮ ಜಮೀನು ಎಷ್ಟಿದೆ? ಎಕರೆ ಅಥವಾ ಹೆಕ್ಟೇರ್‌ನಲ್ಲಿ ಹೇಳಿ.', landEx: 'ಉದಾಹರಣೆ: ಎರಡು ಎಕರೆ.',
    landUnit: (n) => `ನೀವು ${n} ಎಂದಿರಿ. ಇದು ಎಕರೆಯೇ ಅಥವಾ ಹೆಕ್ಟೇರ್‌ವೇ?`,
    landNeedsArea: (u) => `ಎಷ್ಟು ${u === 'acre' ? 'ಎಕರೆ' : 'ಹೆಕ್ಟೇರ್'}? ಸಂಖ್ಯೆ ಹೇಳಿ.`,
    date: 'ನಿಮಗೆ ಈ ಯಂತ್ರ ಯಾವಾಗ ಬೇಕು?', dateEx: 'ಇಂದು, ನಾಳೆ, ಕೆಲವು ದಿನಗಳಲ್ಲಿ ಅಥವಾ ದಿನಾಂಕ ಹೇಳಿ. ಉದಾಹರಣೆ: 20 ಡಿಸೆಂಬರ್.',
    dateNoMonth: 'ಯಾವ ತಿಂಗಳ ದಿನಾಂಕ? ದಿನಾಂಕ ಮತ್ತು ತಿಂಗಳು ಎರಡೂ ಹೇಳಿ.',
    urgency: 'ಇದು ತುರ್ತೇ? ಸಾಮಾನ್ಯ, ತುರ್ತು ಅಥವಾ ತುರ್ತುಪರಿಸ್ಥಿತಿ ಎಂದು ಹೇಳಿ.', urgencyEx: 'ಉದಾಹರಣೆ: ತುರ್ತು.',
    budget: 'ನಿಮ್ಮ ಅಂದಾಜು ಬಜೆಟ್ ರೂಪಾಯಿಗಳಲ್ಲಿ ಎಷ್ಟು? ಗೊತ್ತಿಲ್ಲದಿದ್ದರೆ "ಗೊತ್ತಿಲ್ಲ" ಎನ್ನಿ.', budgetEx: 'ಉದಾಹರಣೆ: ಐದು ಸಾವಿರ ರೂಪಾಯಿ.',
    name: 'ನಿಮ್ಮ ಹೆಸರು ಹೇಳಿ. ಹೇಳಲು ಇಷ್ಟವಿಲ್ಲದಿದ್ದರೆ "ಬೇಡ" ಎನ್ನಿ.', nameEx: 'ಉದಾಹರಣೆ: ನನ್ನ ಹೆಸರು ರಮೇಶ.',
    confirmQ: 'ಈ ಮಾಹಿತಿ ಸರಿಯೇ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ.',
    editSelect: 'ಯಾವ ಮಾಹಿತಿ ಬದಲಾಯಿಸಬೇಕು? ಊರು, ಯಂತ್ರ, ಕೆಲಸ, ಜಮೀನು, ದಿನಾಂಕ, ತುರ್ತು, ಬಜೆಟ್ ಅಥವಾ ಹೆಸರು.',
    retryIntro: 'ಕ್ಷಮಿಸಿ, ನನಗೆ ಸರಿಯಾಗಿ ಅರ್ಥವಾಗಲಿಲ್ಲ.',
    useButtons: 'ಕೆಳಗಿನ ಬಟನ್‌ಗಳನ್ನು ಬಳಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.',
    noInput: 'ಧ್ವನಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಮಾತನಾಡಿ.',
    pastDate: 'ಈ ದಿನಾಂಕ ಮುಗಿದುಹೋಗಿದೆ. ಇಂದಿನ ಅಥವಾ ಮುಂದಿನ ದಿನಾಂಕ ಹೇಳಿ.',
    tooFar: 'ಈ ದಿನಾಂಕ ತುಂಬಾ ದೂರದಲ್ಲಿದೆ. ಒಂದು ವರ್ಷದೊಳಗಿನ ದಿನಾಂಕ ಹೇಳಿ.',
    landInvalid: 'ಜಮೀನಿನ ವಿಸ್ತೀರ್ಣ ಸರಿಯಿಲ್ಲ ಎನಿಸುತ್ತದೆ. ಸೊನ್ನೆಗಿಂತ ಹೆಚ್ಚಿನ ವಾಸ್ತವಿಕ ಸಂಖ್ಯೆ ಹೇಳಿ.',
    budgetInvalid: 'ಮೊತ್ತ ಅರ್ಥವಾಗಲಿಲ್ಲ. ರೂಪಾಯಿಗಳಲ್ಲಿ ಮೊತ್ತ ಹೇಳಿ, ಅಥವಾ "ಗೊತ್ತಿಲ್ಲ" ಎನ್ನಿ.',
    ack: 'ಸರಿ.',
    completed: 'ನಿಮ್ಮ ಬೇಡಿಕೆ Namma Aroura ನಲ್ಲಿ ದಾಖಲಾಗಿದೆ. ಹತ್ತಿರದ ಸೇವಾ ಪೂರೈಕೆದಾರರಿಗೆ ಇದು ಕಾಣಿಸುತ್ತದೆ. ಸೇವೆ ಸಿಗುವುದಕ್ಕೆ ಖಾತರಿ ಇಲ್ಲ.',
    summaryIntro: 'ನಿಮ್ಮ ಬೇಡಿಕೆ ಹೀಗಿದೆ:',
    notSet: 'ಹೇಳಿಲ್ಲ', skipped: 'ಹೇಳಿಲ್ಲ',
    fewDays: (iso) => `ಕೆಲವು ದಿನಗಳಲ್ಲಿ (${formatDate(iso)} ರೊಳಗೆ)`,
    acre: 'ಎಕರೆ', hectare: 'ಹೆಕ್ಟೇರ್', rupees: 'ರೂಪಾಯಿ',
  },
  'bn-IN': {
    language: 'নমস্কার! আমি Namma Aroura। আপনি কোন ভাষায় কথা বলতে চান? বাংলা, কন্নড়, মারাঠি, হিন্দি না ইংরেজি?',
    village: 'আপনার গ্রাম কোনটি?', villageEx: 'শুধু গ্রামের নাম বলুন।',
    villagePick: (n) => `আমি এই গ্রামগুলো পেয়েছি: ${n}। এগুলোর মধ্যে আপনার কোনটি? বোতাম চাপুন বা "কোনোটিই নয়" বলুন।`, villageNone: 'কোনোটিই নয়', villageList: 'তালিকা থেকে গ্রাম বেছে নিন',
    villageConfirm: (r) => `আপনি "${r}" বললেন। এই গ্রাম আমাদের তালিকায় পাওয়া যায়নি। এই গ্রামটিই কি ঠিক? হ্যাঁ বা না বলুন।`,
    machinery: 'আপনার কোন কৃষি যন্ত্র দরকার?', machineryEx: 'যেমন ট্র্যাক্টর, রোটাভেটর, হারভেস্টার বা স্প্রেয়ার।',
    operation: 'এই যন্ত্র দিয়ে কোন কাজ করবেন?', operationEx: 'যেমন চাষ, বপন, ফসল কাটা বা স্প্রে করা।',
    land: 'আপনার জমি কতটা? একর বা হেক্টরে বলুন।', landEx: 'উদাহরণ: দুই একর।',
    landUnit: (n) => `আপনি ${n} বললেন। এটা কি একর না হেক্টর?`,
    landNeedsArea: (u) => `কত ${u === 'acre' ? 'একর' : 'হেক্টর'}? সংখ্যাটি বলুন।`,
    date: 'আপনার এই যন্ত্র কবে দরকার?', dateEx: 'আজ, কাল, কয়েক দিনের মধ্যে বা তারিখ বলুন। যেমন: ২০ ডিসেম্বর।',
    dateNoMonth: 'কোন মাসের তারিখ? তারিখ আর মাস দুটোই বলুন।',
    urgency: 'এটা কি জরুরি? স্বাভাবিক, জরুরি বা জরুরি অবস্থা বলুন।', urgencyEx: 'উদাহরণ: জরুরি।',
    budget: 'আপনার আনুমানিক বাজেট কত টাকা? জানা না থাকলে "জানি না" বলুন।', budgetEx: 'উদাহরণ: পাঁচ হাজার টাকা।',
    name: 'আপনার নাম বলুন। না বলতে চাইলে "থাক" বলুন।', nameEx: 'উদাহরণ: আমার নাম রমেশ।',
    confirmQ: 'এই তথ্য কি ঠিক আছে? হ্যাঁ বা না বলুন।',
    editSelect: 'কোন তথ্য বদলাতে চান? গ্রাম, যন্ত্র, কাজ, জমি, তারিখ, জরুরি, বাজেট বা নাম।',
    retryIntro: 'দুঃখিত, আমি ঠিক বুঝতে পারিনি।',
    useButtons: 'নিচের বোতাম ব্যবহার করুন বা টাইপ করুন।',
    noInput: 'কোনো আওয়াজ শোনা যায়নি। আবার বলুন।',
    pastDate: 'এই তারিখ পেরিয়ে গেছে। আজ বা পরের কোনো তারিখ বলুন।',
    tooFar: 'এই তারিখ অনেক দূরে। এক বছরের মধ্যের তারিখ বলুন।',
    landInvalid: 'জমির পরিমাণ ঠিক মনে হচ্ছে না। শূন্যের বেশি একটি বাস্তবসম্মত সংখ্যা বলুন।',
    budgetInvalid: 'টাকার অঙ্ক বুঝতে পারিনি। টাকায় অঙ্ক বলুন, বা "জানি না" বলুন।',
    ack: 'ঠিক আছে।',
    completed: 'আপনার অনুরোধ Namma Aroura-তে নথিভুক্ত হয়েছে। কাছাকাছি সেবাদাতারা এটি দেখতে পাবেন। সেবা পাওয়ার নিশ্চয়তা নেই।',
    summaryIntro: 'আপনার অনুরোধ এইরকম:',
    notSet: 'বলা হয়নি', skipped: 'বলা হয়নি',
    fewDays: (iso) => `কয়েক দিনের মধ্যে (${formatDate(iso)} এর মধ্যে)`,
    acre: 'একর', hectare: 'হেক্টর', rupees: 'টাকা',
  },
}

export const FIELD_LABELS: Partial<Record<Language, Record<string, string>>> & { 'en-IN': Record<string, string> } = {
  'mr-IN': { village: 'गाव', machineryType: 'यंत्र', operation: 'काम', land: 'जमीन', requiredDate: 'तारीख', urgency: 'तातडी', budgetAmount: 'बजेट', farmerName: 'नाव' },
  'hi-IN': { village: 'गाँव', machineryType: 'मशीन', operation: 'काम', land: 'ज़मीन', requiredDate: 'तारीख', urgency: 'ज़रूरत', budgetAmount: 'बजट', farmerName: 'नाम' },
  'kn-IN': { village: 'ಊರು', machineryType: 'ಯಂತ್ರ', operation: 'ಕೆಲಸ', land: 'ಜಮೀನು', requiredDate: 'ದಿನಾಂಕ', urgency: 'ತುರ್ತು', budgetAmount: 'ಬಜೆಟ್', farmerName: 'ಹೆಸರು' },
  'bn-IN': { village: 'গ্রাম', machineryType: 'যন্ত্র', operation: 'কাজ', land: 'জমি', requiredDate: 'তারিখ', urgency: 'জরুরি', budgetAmount: 'বাজেট', farmerName: 'নাম' },
  'en-IN': { village: 'Village', machineryType: 'Machinery', operation: 'Operation', land: 'Land size', requiredDate: 'Required date', urgency: 'Urgency', budgetAmount: 'Budget', farmerName: 'Name' },
}

/**
 * Language used to PHRASE questions. Only some languages have hand-written prompts. For every other language we use
 * English text and say so on screen (voice.promptsEnglish) – we never borrow another Indian language silently.
 */
export const promptLang = (l: Language): Language => (PROMPTS[l] ? l : 'en-IN')
export const hasPrompts = (l: Language) => !!PROMPTS[l]
export const getPrompts = (l: Language): Prompts => PROMPTS[promptLang(l)] as Prompts
export const getFieldLabels = (l: Language): Record<string, string> => FIELD_LABELS[l] ?? FIELD_LABELS['en-IN']
/** Languages in which questions can be asked (and spoken) in the farmer's own language today. */
export const PROMPT_LANGUAGES = (Object.keys(PROMPTS) as Language[])

export const UI_TEXT = {
  ack: (l: Language) => getPrompts(l).ack,
}

export interface SummaryData {
  village?: string; villageLabel?: string; machineryType?: MachineryType; operation?: Operation
  landArea?: number; landUnit?: LandUnit; requiredDate?: string; dateNote?: 'within_few_days' | null
  urgency?: Urgency; budgetAmount?: number | null; farmerName?: string | null
}

export function summaryRows(l: Language, d: SummaryData): { key: string; label: string; value: string }[] {
  const P = getPrompts(l)
  const L = getFieldLabels(l)
  return [
    { key: 'village', label: L.village, value: d.villageLabel ?? d.village ?? '—' },
    { key: 'machineryType', label: L.machineryType, value: d.machineryType ? machineryLabel(d.machineryType, l) : '—' },
    { key: 'operation', label: L.operation, value: d.operation ? operationLabel(d.operation, l) : '—' },
    { key: 'land', label: L.land, value: d.landArea != null && d.landUnit ? `${d.landArea} ${d.landUnit === 'acre' ? P.acre : P.hectare}` : '—' },
    { key: 'requiredDate', label: L.requiredDate, value: d.requiredDate ? (d.dateNote === 'within_few_days' ? P.fewDays(d.requiredDate) : formatDate(d.requiredDate)) : '—' },
    { key: 'urgency', label: L.urgency, value: d.urgency ? urgencyLabel(d.urgency, l) : '—' },
    { key: 'budgetAmount', label: L.budgetAmount, value: d.budgetAmount != null ? `₹${d.budgetAmount}` : P.skipped },
    { key: 'farmerName', label: L.farmerName, value: d.farmerName ? d.farmerName : P.skipped },
  ]
}

export function spokenSummary(l: Language, d: SummaryData): string {
  const P = getPrompts(l)
  // The farmer's name is shown on screen but never read aloud: spoken text may be sent to a TTS service.
  const parts = summaryRows(l, d).filter((r) => r.key !== 'farmerName').map((r) => `${r.label}: ${r.value.replace('₹', '')}${r.key === 'budgetAmount' && d.budgetAmount != null ? ' ' + P.rupees : ''}`)
  return `${P.summaryIntro} ${parts.join('. ')}.`
}
