'use strict';

// Rule versions are dated. Missing client numbers (deadline unit, debarment years)
// stay out of this table until those answers arrive.
const VERSIONS = [
  {
    id: '1403-11-08',
    effective: '2025-01-27',
    jalali: '1403/11/08',
    title: 'دستورالعمل اجرایی بند ب، اصلاح ۱۴۰۳/۱۱/۰۸',
    rules: ['mould-design', 'bonus-insurance', 'consulting-cap']
  },
  {
    id: '1404-06-17',
    effective: '2025-09-08',
    jalali: '1404/06/17',
    title: 'الحاقیه عاملیت شرکت فرعی یا وابسته',
    rules: ['subsidiary-agency', 'credit-to-parent']
  }
];

const TAX_GOAL_PRODUCT = 'تولید محصول جدید یا ارتقاء محصولات موجود';
const TAX_GOAL_PROCESS = 'بهبود فرایند تولید';
const TAX_REG_TYPES = {
  [TAX_GOAL_PRODUCT]: [
    'ساخت و تولید نمونه اولیه',
    'واحد آزمایشی در مقیاس آزمایشگاهی، پایلوت یا نیمه‌صنعتی',
    'طراحی مهندسی',
    'تولید آزمایشی در مقیاس صنعتی',
    'کارآزمایی بالینی',
    'توسعه نرم‌افزار در حوزه فناوری اطلاعات'
  ],
  [TAX_GOAL_PROCESS]: ['طراحی مهندسی', 'ارتقاء فناوری']
};

function activeVersions(now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  return VERSIONS.filter(version => version.effective <= day);
}

function currentVersion(now = new Date()) {
  return activeVersions(now).at(-1) || VERSIONS[0];
}

function agencyActive(now = new Date()) {
  return activeVersions(now).some(version => version.rules.includes('subsidiary-agency'));
}

module.exports = {VERSIONS, TAX_GOAL_PRODUCT, TAX_GOAL_PROCESS, TAX_REG_TYPES, activeVersions, currentVersion, agencyActive};
