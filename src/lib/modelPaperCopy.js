// Copy for the fixed full-length model papers (/model-papers) and their section scores.
const t = (en, bn) => ({ en, bn });
const bnNum = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

export const MP = Object.freeze({
  title: t('WBPSC Clerkship model papers', 'WBPSC ক্লার্কশিপ মডেল প্রশ্নপত্র'),
  intro: t(
    'Fifteen full papers in the real Part-I pattern, at three levels: start Easy, move to Exam level, then test yourself on Hard. Every student gets the same paper, so your rank is a fair comparison. Questions come from our checked bank, matched to the topic mix of the real Clerkship papers.',
    'আসল পার্ট-I ধাঁচে পনেরোটি পূর্ণ প্রশ্নপত্র, তিনটি স্তরে: সহজ দিয়ে শুরু করো, তারপর পরীক্ষার মান, শেষে কঠিন। সবাই একই প্রশ্নপত্র পায়, তাই তোমার র‍্যাঙ্ক ন্যায্য তুলনা। প্রশ্নগুলো আমাদের যাচাই করা প্রশ্নভান্ডার থেকে, আসল ক্লার্কশিপ প্রশ্নপত্রের টপিক-অনুপাত মেনে।',
  ),
  pattern: t('Exam pattern', 'পরীক্ষার ধাঁচ'),
  patternLine: (q, min, neg) => t(`${q} questions · ${min} minutes · +1 for a right answer, −${neg} for a wrong one`, `${bnNum(q)}টি প্রশ্ন · ${bnNum(min)} মিনিট · সঠিক উত্তরে +১, ভুলে −${bnNum(neg)}`),
  sectionCount: (n) => t(`${n} questions`, `${bnNum(n)}টি প্রশ্ন`),
  realExam: t('Like the real exam, the clock does not stop once you start. Keep 90 minutes free.', 'আসল পরীক্ষার মতো, শুরু করলে ঘড়ি থামে না। ৯০ মিনিট সময় হাতে রেখে শুরু করো।'),
  start: t('Start paper', 'প্রশ্নপত্র শুরু করো'),
  again: t('Take again', 'আবার দাও'),
  starting: t('Starting…', 'শুরু হচ্ছে…'),
  best: (score, max) => t(`Best: ${score} / ${max}`, `সেরা: ${bnNum(score)} / ${bnNum(max)}`),
  attempts: (n) => t(n === 1 ? '1 attempt' : `${n} attempts`, `${bnNum(n)} বার দেওয়া`),
  report: t('See report', 'রিপোর্ট দেখো'),
  unavailable: t('Being updated', 'হালনাগাদ চলছে'),
  signIn: t('Sign in to take a paper', 'প্রশ্নপত্র দিতে সাইন ইন করো'),
  language: t('Question language', 'প্রশ্নের ভাষা'),
  failed: t('Could not start the paper. Please try again.', 'প্রশ্নপত্র শুরু করা গেল না। আবার চেষ্টা করো।'),
  empty: t('Model papers are not available right now.', 'এখন মডেল প্রশ্নপত্র পাওয়া যাচ্ছে না।'),
  allLevels: t('All', 'সব'),
  levelFilter: t('Paper level', 'প্রশ্নপত্রের স্তর'),
  // Results page: marks per section of a full paper.
  sections: t('Section scores', 'বিভাগভিত্তিক নম্বর'),
  sectionLine: (c, w, s) => t(`${c} right · ${w} wrong · ${s} skipped`, `${bnNum(c)} সঠিক · ${bnNum(w)} ভুল · ${bnNum(s)} ছাড়া`),
  menu: t('Model papers', 'মডেল প্রশ্নপত্র'),
  menuSub: t('15 full Clerkship papers · easy to hard', 'পরীক্ষার ধাঁচে ১৫টি পূর্ণ ক্লার্কশিপ প্রশ্নপত্র · সহজ থেকে কঠিন'),
});
