import type { Citation, Difficulty, Question, TrustLevel } from '../../domain/types';
import { APTITUDE } from './profiles';

// Hand-built demo questions in TNPSC style, used to prove the test engine
// before ingestion exists (build step 1). They are labelled "Demo Set" and are
// not real previous-year papers. Citations point to the general reference a
// learner would check; real imported questions will cite the user's own files.

interface Extra {
  explanation: string;
  citation?: Citation;
  trust?: TrustLevel;
  set?: 'A' | 'B';
}

let qNo = { A: 0, B: 0 };

function mcq(
  id: string,
  subject: string,
  difficulty: Difficulty,
  stem: string,
  options: string[],
  correct: number,
  extra: Extra,
): Question {
  const set = extra.set ?? 'A';
  qNo[set] += 1;
  return {
    id: `demo-${id}`,
    type: 'mcq_single',
    stem,
    options,
    correct_options: [correct],
    trust: extra.trust ?? 'key_provided',
    source: { kind: 'sample', paper_label: `Demo Set ${set}`, q_no: qNo[set] },
    subject,
    difficulty,
    explanation: extra.explanation,
    citation: extra.citation,
  };
}

const constitution = (article: string): Citation => ({ kind: 'book', title: 'Constitution of India', locator: article });
const computed: Citation = { kind: 'computed', title: 'Worked by the app', locator: 'See the working in the explanation' };

function build(): Question[] {
  qNo = { A: 0, B: 0 };
  return [
    // General Science
    mcq('sci-1', 'General Science', 'easy', 'What is the SI unit of electric current?', ['Volt', 'Ampere', 'Ohm', 'Watt'], 1, {
      explanation: 'The ampere is one of the seven SI base units and measures electric current.',
      citation: { kind: 'book', title: 'Class 10 Science (State Board)', locator: 'Electricity' },
    }),
    mcq('sci-2', 'General Science', 'easy', 'Deficiency of which vitamin causes scurvy?', ['Vitamin A', 'Vitamin B1', 'Vitamin C', 'Vitamin D'], 2, {
      explanation: 'Scurvy is caused by a lack of vitamin C (ascorbic acid), which the body needs to make collagen.',
      citation: { kind: 'book', title: 'Class 9 Science (State Board)', locator: 'Nutrition and health' },
    }),
    mcq('sci-3', 'General Science', 'easy', 'What is the chemical formula of common salt?', ['NaCl', 'KCl', 'Na2CO3', 'NaHCO3'], 0, {
      explanation: 'Common salt is sodium chloride, NaCl. Na2CO3 is washing soda and NaHCO3 is baking soda.',
      citation: { kind: 'book', title: 'Class 10 Science (State Board)', locator: 'Acids, bases and salts' },
      set: 'B',
    }),
    mcq('sci-4', 'General Science', 'easy', 'Which gas do green plants take in for photosynthesis?', ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], 2, {
      explanation: 'Plants take in carbon dioxide and water and, using sunlight, make glucose and release oxygen.',
      citation: { kind: 'book', title: 'Class 10 Science (State Board)', locator: 'Plant physiology' },
      trust: 'derived_grounded',
    }),
    mcq('sci-5', 'General Science', 'medium', 'What is the pH of pure water at 25 °C?', ['0', '5', '7', '14'], 2, {
      explanation: 'Pure water is neutral; at 25 °C its pH is 7. Values below 7 are acidic and above 7 are basic.',
      citation: { kind: 'book', title: 'Class 10 Science (State Board)', locator: 'Acids, bases and salts' },
      set: 'B',
    }),
    mcq('sci-6', 'General Science', 'easy', 'Which cell organelle is known as the powerhouse of the cell?', ['Ribosome', 'Mitochondrion', 'Golgi body', 'Lysosome'], 1, {
      explanation: 'Mitochondria carry out cellular respiration and produce most of the cell’s ATP.',
      citation: { kind: 'book', title: 'Class 9 Science (State Board)', locator: 'Cell biology' },
    }),

    // Geography
    mcq('geo-1', 'Geography', 'easy', 'Which is the longest river in India?', ['Godavari', 'Ganga', 'Brahmaputra', 'Kaveri'], 1, {
      explanation: 'The Ganga is the longest river flowing within India.',
      citation: { kind: 'book', title: 'Class 10 Social Science (State Board)', locator: 'India: drainage' },
    }),
    mcq('geo-2', 'Geography', 'medium', 'Which of these states does NOT share a land border with Tamil Nadu?', ['Kerala', 'Karnataka', 'Andhra Pradesh', 'Telangana'], 3, {
      explanation: 'Tamil Nadu borders Kerala, Karnataka and Andhra Pradesh. Telangana does not touch Tamil Nadu.',
      citation: { kind: 'book', title: 'Class 10 Social Science (State Board)', locator: 'Tamil Nadu: location and boundaries' },
      set: 'B',
    }),
    mcq('geo-3', 'Geography', 'medium', 'Indian Standard Time is based on which longitude?', ['68°7′ E', '82°30′ E', '88°30′ E', '97°25′ E'], 1, {
      explanation: 'The standard meridian of India is 82°30′ E, passing near Mirzapur in Uttar Pradesh.',
      citation: { kind: 'book', title: 'Class 10 Social Science (State Board)', locator: 'India: location' },
    }),
    mcq('geo-4', 'Geography', 'easy', 'Where does the river Kaveri originate?', ['Talakaveri, Karnataka', 'Mahabaleshwar, Maharashtra', 'Amarkantak, Madhya Pradesh', 'Nashik, Maharashtra'], 0, {
      explanation: 'The Kaveri rises at Talakaveri in the Brahmagiri hills of Kodagu district, Karnataka.',
      citation: { kind: 'book', title: 'Class 10 Social Science (State Board)', locator: 'India: drainage' },
      set: 'B',
    }),
    mcq('geo-5', 'Geography', 'easy', 'Which city of Tamil Nadu is called the "Manchester of South India"?', ['Madurai', 'Tiruchirappalli', 'Coimbatore', 'Salem'], 2, {
      explanation: 'Coimbatore earned the name for its large cotton textile industry.',
      citation: { kind: 'book', title: 'Class 10 Social Science (State Board)', locator: 'Tamil Nadu: industries' },
      trust: 'derived_grounded',
    }),

    // History & Culture of India
    mcq('his-1', 'History & Culture of India', 'medium', 'Which Harappan site is known for its dockyard?', ['Harappa', 'Mohenjo-daro', 'Lothal', 'Kalibangan'], 2, {
      explanation: 'Lothal in Gujarat has a brick-lined basin widely identified as a dockyard.',
      citation: { kind: 'book', title: 'Class 6 Social Science (State Board)', locator: 'Indus civilisation' },
    }),
    mcq('his-2', 'History & Culture of India', 'easy', 'Who founded the Maurya Empire?', ['Ashoka', 'Bindusara', 'Chandragupta Maurya', 'Bimbisara'], 2, {
      explanation: 'Chandragupta Maurya founded the empire around 321 BCE with the help of Chanakya.',
      citation: { kind: 'book', title: 'Class 6 Social Science (State Board)', locator: 'The Mauryan empire' },
      set: 'B',
    }),

    // Indian National Movement
    mcq('inm-1', 'Indian National Movement', 'easy', 'In which year did Gandhi lead the Dandi March?', ['1920', '1930', '1942', '1919'], 1, {
      explanation: 'The Salt March to Dandi began on 12 March 1930 and opened the Civil Disobedience Movement.',
      citation: { kind: 'book', title: 'Class 10 Social Science (State Board)', locator: 'Freedom struggle' },
    }),
    mcq('inm-2', 'Indian National Movement', 'medium', 'Who led the Vedaranyam Salt Satyagraha in Tamil Nadu?', ['V. O. Chidambaram', 'C. Rajagopalachari', 'K. Kamaraj', 'Subramania Bharati'], 1, {
      explanation: 'C. Rajagopalachari marched from Tiruchirappalli to Vedaranyam in April 1930 to break the salt law.',
      citation: { kind: 'book', title: 'Class 10 Social Science (State Board)', locator: 'Tamil Nadu in the freedom struggle' },
      set: 'B',
    }),

    // Indian Polity
    mcq('pol-1', 'Indian Polity', 'easy', 'Which Article of the Constitution abolishes untouchability?', ['Article 14', 'Article 15', 'Article 17', 'Article 21'], 2, {
      explanation: 'Article 17 abolishes untouchability and forbids its practice in any form.',
      citation: constitution('Article 17'),
    }),
    mcq('pol-2', 'Indian Polity', 'medium', 'Fundamental Duties were added to the Constitution by which amendment?', ['24th', '42nd', '44th', '73rd'], 1, {
      explanation: 'The 42nd Amendment (1976) added Part IVA, Article 51A, listing the Fundamental Duties.',
      citation: constitution('Part IVA, Article 51A'),
      set: 'B',
    }),
    mcq('pol-3', 'Indian Polity', 'easy', 'What is the minimum age to become a member of the Lok Sabha?', ['18 years', '21 years', '25 years', '30 years'], 2, {
      explanation: 'Article 84 sets the minimum age for the Lok Sabha at 25 years (30 for the Rajya Sabha).',
      citation: constitution('Article 84'),
    }),
    mcq('pol-4', 'Indian Polity', 'medium', 'The Right to Constitutional Remedies is given under which Article?', ['Article 19', 'Article 21', 'Article 32', 'Article 226'], 2, {
      explanation: 'Article 32 lets a person move the Supreme Court to enforce Fundamental Rights. Article 226 gives High Courts similar but wider writ powers.',
      citation: constitution('Article 32'),
      set: 'B',
    }),

    // Indian Economy
    mcq('eco-1', 'Indian Economy', 'medium', 'In which year was the Reserve Bank of India established?', ['1935', '1947', '1949', '1951'], 0, {
      explanation: 'The RBI began operations on 1 April 1935 under the RBI Act, 1934. It was nationalised in 1949.',
      citation: { kind: 'web', title: 'Reserve Bank of India: About us', url: 'https://www.rbi.org.in' },
    }),
    mcq('eco-2', 'Indian Economy', 'easy', 'The Goods and Services Tax (GST) came into force in India on', ['1 April 2016', '1 July 2017', '1 January 2018', '1 April 2017'], 1, {
      explanation: 'GST was introduced nationwide on 1 July 2017 after the 101st Constitutional Amendment.',
      citation: { kind: 'web', title: 'GST Council', url: 'https://gstcouncil.gov.in' },
      set: 'B',
    }),

    // History, Culture & Heritage of Tamil Nadu
    mcq('tn-1', 'History, Culture & Heritage of Tamil Nadu', 'easy', 'How many couplets (kurals) are there in the Thirukkural?', ['1080', '1330', '1500', '133'], 1, {
      explanation: 'The Thirukkural has 133 chapters of 10 couplets each, 1330 in total.',
      citation: { kind: 'book', title: 'Class 10 Tamil (State Board)', locator: 'Thirukkural' },
    }),
    mcq('tn-2', 'History, Culture & Heritage of Tamil Nadu', 'easy', 'Who built the Brihadeeswarar Temple at Thanjavur?', ['Rajendra Chola I', 'Rajaraja Chola I', 'Narasimhavarman I', 'Karikala Chola'], 1, {
      explanation: 'Rajaraja Chola I completed the temple around 1010 CE. It is a UNESCO World Heritage Site.',
      citation: { kind: 'book', title: 'Class 7 Social Science (State Board)', locator: 'The Cholas' },
      set: 'B',
    }),
    mcq('tn-3', 'History, Culture & Heritage of Tamil Nadu', 'medium', 'The Self-Respect Movement was started in 1925 by', ['C. N. Annadurai', 'E. V. Ramasamy (Periyar)', 'Ayothidasa Pandithar', 'P. Theagaraya Chetty'], 1, {
      explanation: 'Periyar E. V. Ramasamy launched the Self-Respect Movement in 1925 to oppose caste discrimination.',
      citation: { kind: 'book', title: 'Class 10 Social Science (State Board)', locator: 'Social reform movements in Tamil Nadu' },
      trust: 'derived_grounded',
    }),

    // Development Administration in Tamil Nadu
    mcq('dev-1', 'Development Administration in Tamil Nadu', 'medium', 'The Nutritious Noon Meal Programme was extended across Tamil Nadu in which year?', ['1956', '1972', '1982', '1995'], 2, {
      explanation: 'The Puratchi Thalaivar MGR Nutritious Meal Programme was launched on 1 July 1982.',
      citation: { kind: 'book', title: 'Class 12 Political Science / Economics (State Board)', locator: 'Welfare schemes in Tamil Nadu' },
      trust: 'unverified',
    }),

    // Aptitude & Mental Ability (answers worked by hand, shown in explanation)
    mcq('apt-1', APTITUDE, 'easy', 'Find the simple interest on ₹5,000 at 8% per annum for 3 years.', ['₹1,000', '₹1,200', '₹1,500', '₹1,800'], 1, {
      explanation: 'SI = P × R × T / 100 = 5000 × 8 × 3 / 100 = ₹1,200.',
      citation: computed,
    }),
    mcq('apt-2', APTITUDE, 'easy', 'What is the HCF of 36 and 48?', ['6', '8', '12', '24'], 2, {
      explanation: '36 = 2² × 3², 48 = 2⁴ × 3. Common factors: 2² × 3 = 12.',
      citation: computed,
      set: 'B',
    }),
    mcq('apt-3', APTITUDE, 'easy', 'What is the LCM of 12, 15 and 20?', ['30', '60', '120', '180'], 1, {
      explanation: '12 = 2² × 3, 15 = 3 × 5, 20 = 2² × 5. LCM = 2² × 3 × 5 = 60.',
      citation: computed,
    }),
    mcq('apt-4', APTITUDE, 'medium', 'A train 240 m long passes a pole in 12 seconds. What is its speed?', ['54 km/h', '60 km/h', '72 km/h', '80 km/h'], 2, {
      explanation: 'Speed = 240 / 12 = 20 m/s. 20 × 18/5 = 72 km/h.',
      citation: computed,
      set: 'B',
    }),
    mcq('apt-5', APTITUDE, 'easy', 'What is the average of the first 10 natural numbers?', ['5', '5.5', '6', '10'], 1, {
      explanation: 'Sum = 10 × 11 / 2 = 55. Average = 55 / 10 = 5.5.',
      citation: computed,
    }),
    mcq('apt-6', APTITUDE, 'easy', 'What is 25% of 480?', ['96', '120', '125', '140'], 1, {
      explanation: '25% = 1/4. 480 / 4 = 120.',
      citation: computed,
      set: 'B',
    }),
    mcq('apt-7', APTITUDE, 'medium', 'Find the next number: 2, 6, 12, 20, 30, ?', ['36', '40', '42', '44'], 2, {
      explanation: 'Differences are 4, 6, 8, 10, so the next is 12: 30 + 12 = 42. (Each term is n × (n + 1).)',
      citation: computed,
    }),
    mcq('apt-8', APTITUDE, 'easy', 'Divide ₹1,200 in the ratio 3 : 5. What is the larger share?', ['₹450', '₹700', '₹750', '₹800'], 2, {
      explanation: 'Total parts = 8. One part = 1200 / 8 = 150. Larger share = 5 × 150 = ₹750.',
      citation: computed,
      set: 'B',
    }),
    mcq('apt-9', APTITUDE, 'hard', 'Find the compound interest on ₹10,000 at 10% per annum for 2 years, compounded annually.', ['₹2,000', '₹2,050', '₹2,100', '₹2,200'], 2, {
      explanation: 'Amount = 10000 × 1.1² = ₹12,100. CI = 12,100 − 10,000 = ₹2,100.',
      citation: computed,
    }),
    mcq('apt-10', APTITUDE, 'medium', '6 workers finish a job in 10 days. How many days will 15 workers take at the same rate?', ['3', '4', '5', '6'], 1, {
      explanation: 'Work = 6 × 10 = 60 worker-days. 60 / 15 = 4 days.',
      citation: computed,
      set: 'B',
    }),

    // General English (Part A for Type 1 papers)
    mcq('eng-1', 'General English', 'easy', 'Choose the synonym of "abundant".', ['Scarce', 'Plentiful', 'Rare', 'Empty'], 1, {
      explanation: '"Abundant" means existing in large quantities, the same as "plentiful".',
      citation: { kind: 'book', title: 'Class 10 English (State Board)', locator: 'Vocabulary' },
    }),
    mcq('eng-2', 'General English', 'easy', 'Choose the antonym of "ancient".', ['Old', 'Antique', 'Modern', 'Historic'], 2, {
      explanation: '"Ancient" means very old; its opposite is "modern".',
      citation: { kind: 'book', title: 'Class 10 English (State Board)', locator: 'Vocabulary' },
      set: 'B',
    }),
    mcq('eng-3', 'General English', 'easy', 'Fill in the article: "He is ___ honest man."', ['a', 'an', 'the', 'no article'], 1, {
      explanation: '"Honest" begins with a vowel sound (the h is silent), so it takes "an".',
      citation: { kind: 'book', title: 'Class 10 English (State Board)', locator: 'Grammar: articles' },
    }),
    mcq('eng-4', 'General English', 'easy', 'What is the plural of "child"?', ['Childs', 'Childes', 'Children', 'Childrens'], 2, {
      explanation: '"Child" has the irregular plural "children".',
      citation: { kind: 'book', title: 'Class 10 English (State Board)', locator: 'Grammar: nouns' },
      trust: 'unverified',
      set: 'B',
    }),
  ];
}

export const SAMPLE_QUESTIONS: Question[] = build();
