export type Locale = "en" | "hi";

export interface TranslationDictionary {
  nav: {
    modules: string;
    roadmap: string;
    about: string;
    portal: string;
    signIn: string;
    dashboard: string;
  };
  hero: {
    roleTag: string;
    headline: string;
    blurb: string;
    clickToView: string;
  };
  modules: {
    eyebrow: string;
    title: string;
    subtitle: string;
    clickToExplore: string;
  };
  roadmap: {
    title: string;
    viewAll: string;
    viewModule: string;
  };
  subjects: {
    eyebrow: string;
    title: string;
    subtitle: string;
    cta: string;
  };
  footer: {
    headline: string;
    blurb: string;
  };
  accessibility: {
    title: string;
    animations: string;
    readableMode: string;
    sound: string;
    theme: string;
    language: string;
    on: string;
    off: string;
  };
  dashboard: {
    todaysPriorities: string;
    priorityBoard: string;
    subjectCards: string;
    attendance: string;
    assignments: string;
    announcements: string;
    highPriority: string;
    attention: string;
    upcoming: string;
  };
}

/**
 * Centralized UI translations (EN + HI).
 * Technical microcopy like `missed_deadlines = undefined;` and `/* WELCOME TO CAMPUSOS * /` stays in English.
 */
export const TRANSLATIONS: Record<Locale, TranslationDictionary> = {
  en: {
    nav: {
      modules: "MODULES",
      roadmap: "ROADMAP",
      about: "ABOUT",
      portal: "PORTAL",
      signIn: "SIGN IN",
      dashboard: "DASHBOARD",
    },
    hero: {
      roleTag: "[STUDENT • FACULTY • ADMIN]",
      headline: "THE OPERATING SYSTEM FOR COLLEGE LIFE.",
      blurb:
        "Centralising attendance, assignments, notes, and announcements with a transparent Academic Priority Engine.",
      clickToView: "CLICK TO VIEW MORE",
    },
    modules: {
      eyebrow: "WHAT IT DOES",
      title: "MODULES",
      subtitle:
        "Core academic tools unified under one predictable, high-contrast workspace.",
      clickToExplore: "CLICK TO EXPLORE",
    },
    roadmap: {
      title: "ROADMAP",
      viewAll: ">> VIEW FULL ROADMAP",
      viewModule: "VIEW MODULE ▶",
    },
    subjects: {
      eyebrow: "ATTENDANCE TRACKER",
      title: "SUBJECT CARDS",
      subtitle:
        "Track subject attendance thresholds and spot low-attendance risks early.",
      cta: ">> OPEN STUDENT DASHBOARD",
    },
    footer: {
      headline: "LET'S ORGANIZE CAMPUS LIFE.",
      blurb:
        "Built for 5th-semester CSE. Designed for clarity, speed, and zero missed deadlines.",
    },
    accessibility: {
      title: "ACCESSIBILITY",
      animations: "ANIMATIONS",
      readableMode: "READABLE MODE",
      sound: "SOUND",
      theme: "LANDING THEME",
      language: "LANGUAGE",
      on: "ON",
      off: "OFF",
    },
    dashboard: {
      todaysPriorities: "TODAY'S PRIORITIES",
      priorityBoard: "PRIORITY BOARD",
      subjectCards: "SUBJECT CARDS",
      attendance: "ATTENDANCE",
      assignments: "ASSIGNMENTS",
      announcements: "ANNOUNCEMENTS",
      highPriority: "HIGH",
      attention: "ATTENTION",
      upcoming: "UPCOMING",
    },
  },
  hi: {
    nav: {
      modules: "मॉड्यूल",
      roadmap: "रोडमैप",
      about: "परिचय",
      portal: "पोर्टल",
      signIn: "साइन इन",
      dashboard: "डैशबोर्ड",
    },
    hero: {
      roleTag: "[छात्र • संकाय • व्यवस्थापक]",
      headline: "कॉलेज जीवन के लिए ऑपरेटिंग सिस्टम।",
      blurb:
        "उपस्थिति, असाइनमेंट, नोट्स और घोषणाओं को पारदर्शी अकादमिक प्राथमिकता इंजन के साथ एक साथ लाना।",
      clickToView: "अधिक देखने के लिए क्लिक करें",
    },
    modules: {
      eyebrow: "यह क्या करता है",
      title: "मॉड्यूल",
      subtitle:
        "एक स्पष्ट, उच्च-कंट्रास्ट कार्यक्षेत्र में एकीकृत मुख्य शैक्षणिक उपकरण।",
      clickToExplore: "खोजने के लिए क्लिक करें",
    },
    roadmap: {
      title: "रोडमैप",
      viewAll: ">> पूरा रोडमैप देखें",
      viewModule: "मॉड्यूल देखें ▶",
    },
    subjects: {
      eyebrow: "उपस्थिति ट्रैकर",
      title: "विषय कार्ड",
      subtitle:
        "विषयवार उपस्थिति सीमा ट्रैक करें और कम उपस्थिति के जोखिम को समय पर पहचानें।",
      cta: ">> छात्र डैशबोर्ड खोलें",
    },
    footer: {
      headline: "आइए कैंपस जीवन को व्यवस्थित करें।",
      blurb:
        "5वें सेमेस्टर CSE के लिए निर्मित। स्पष्टता, गति और शून्य छूटी हुई समय-सीमाओं के लिए डिज़ाइन किया गया।",
    },
    accessibility: {
      title: "सुगम्यता",
      animations: "एनिमेशन",
      readableMode: "पठनीय मोड",
      sound: "ध्वनि",
      theme: "लैंडिंग थीम",
      language: "भाषा",
      on: "चालू",
      off: "बंद",
    },
    dashboard: {
      todaysPriorities: "आज की प्राथमिकताएं",
      priorityBoard: "प्राथमिकता बोर्ड",
      subjectCards: "विषय कार्ड",
      attendance: "उपस्थिति",
      assignments: "असाइनमेंट",
      announcements: "घोषणाएं",
      highPriority: "उच्च",
      attention: "ध्यान दें",
      upcoming: "आगामी",
    },
  },
};

export function getTranslations(locale: Locale): TranslationDictionary {
  return TRANSLATIONS[locale] ?? TRANSLATIONS.en;
}
