'use strict';

(function attachJhs1MathematicsContent(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.BECE = root.BECE || {};
    root.BECE.NotesMathContent = root.BECE.NotesMathContent || {};
    root.BECE.NotesMathContent.Jhs1 = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function createJhs1MathematicsContent() {
  function deepFreeze(value) {
    if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
    Object.keys(value).forEach(key => deepFreeze(value[key]));
    return Object.freeze(value);
  }

  const curriculumReference = deepFreeze({
    subjectId: 'mathematics',
    levelId: 'jhs-1',
    strandId: 'number',
    subStrandId: 'number-and-numeration-systems',
    lessonId: 'math-jhs1-place-value-large-numbers',
    publicationState: 'draft'
  });

  const lesson = deepFreeze({
    schemaVersion: 1,
    id: 'math-jhs1-place-value-large-numbers',
    subjectId: 'mathematics',
    levelId: 'jhs-1',
    title: 'Place Value and Large Numbers',
    summary: 'Understand how place value helps us read, write and represent very large numbers, and how it connects to rounding to decimal places and significant figures.',
    contentVersion: '0.1.0-draft',
    status: 'draft',
    learningOutcomes: [
      'Explain how a digit position determines its value in a base-ten numeral.',
      'Read and represent quantities above one billion using place-value charts and expanded form.',
      'Round whole numbers and decimals to specified decimal places and significant figures.'
    ],
    priorKnowledge: 'Learners can read, write and compare whole numbers and recognize the ones, tens, hundreds, thousands and millions places.',
    estimatedMinutes: 18,
    curriculumReferences: [{
      contentStandard: 'B7.1.1.1',
      indicators: ['B7.1.1.1.1'],
      sourcePage: 3
    }],
    sourceReferences: [{
      issuer: 'National Council for Curriculum and Assessment (NaCCA), Ministry of Education, Ghana',
      document: 'Mathematics Common Core Programme Curriculum for JHS1 (B7)–JHS3 (B9)',
      edition: 'September 2020',
      url: 'https://nacca.gov.gh/wp-content/uploads/2023/06/MATHEMATICS.pdf'
    }],
    parts: [
      {
        id: 'place-value-foundations',
        title: 'Understanding place value in very large numbers',
        sections: [
          {
            id: 'base-ten-pattern',
            title: 'The base-ten pattern',
            blocks: [
              {
                id: 'base-ten-introduction',
                type: 'paragraph',
                text: 'Our number system is based on ten. Moving one place to the left makes a digit worth ten times as much; moving one place to the right makes it worth one tenth as much. This repeating pattern helps us read and represent numbers that are larger than one billion.'
              },
              {
                id: 'place-value-key-idea',
                type: 'key-idea',
                text: 'A digit’s value depends on both the digit itself and the position it occupies.'
              },
              {
                id: 'large-number-chart',
                type: 'table',
                headers: ['Place', 'Digit', 'Value'],
                rows: [
                  ['Billions', '3', '3,000,000,000'],
                  ['Hundred millions', '5', '500,000,000'],
                  ['Ten millions', '0', '0'],
                  ['Millions', '7', '7,000,000'],
                  ['Hundred thousands', '2', '200,000'],
                  ['Ten thousands', '0', '0'],
                  ['Thousands', '4', '4,000'],
                  ['Hundreds', '0', '0'],
                  ['Tens', '1', '10'],
                  ['Ones', '8', '8']
                ]
              }
            ]
          },
          {
            id: 'find-a-digit-value',
            title: 'Finding the value of a digit',
            blocks: [
              {
                id: 'digit-value-example',
                type: 'worked-example',
                prompt: 'What is the value of the digit 7 in 3,507,204,018?',
                steps: [
                  { id: 'count-from-right', text: 'Start at the right: ones, tens, hundreds, thousands, ten thousands, hundred thousands, then millions.' },
                  { id: 'locate-seven', text: 'The digit 7 is in the millions place.' },
                  { id: 'multiply-place', text: 'Multiply the digit by its place value: 7 × 1,000,000 = 7,000,000.' }
                ]
              },
              {
                id: 'seven-million-equation',
                type: 'math',
                mathml: {
                  tag: 'mrow',
                  children: [
                    { tag: 'mn', text: '7' },
                    { tag: 'mo', text: '×' },
                    { tag: 'mn', text: '1,000,000' },
                    { tag: 'mo', text: '=' },
                    { tag: 'mn', text: '7,000,000' }
                  ]
                },
                textAlternative: 'Seven multiplied by one million equals seven million.'
              },
              {
                id: 'interactive-place-value',
                type: 'place-value-explorer',
                number: '3507204018',
                label: 'Explore the digits in 3,507,204,018'
              }
            ]
          }
        ]
      },
      {
        id: 'expanded-form-and-rounding',
        title: 'Expanded form and rounding',
        sections: [
          {
            id: 'expanded-form',
            title: 'Writing a number in expanded form',
            blocks: [
              {
                id: 'expanded-form-explanation',
                type: 'paragraph',
                text: 'Expanded form writes a number as the sum of the values of its digits. For 3,507,204,018, the non-zero digits contribute three billion, five hundred million, seven million, two hundred thousand, four thousand, ten and eight.'
              },
              {
                id: 'expanded-form-equation',
                type: 'math',
                mathml: {
                  tag: 'mrow',
                  children: [
                    { tag: 'mn', text: '3,507,204,018' },
                    { tag: 'mo', text: '=' },
                    { tag: 'mn', text: '3,000,000,000' },
                    { tag: 'mo', text: '+' },
                    { tag: 'mn', text: '500,000,000' },
                    { tag: 'mo', text: '+' },
                    { tag: 'mn', text: '7,000,000' },
                    { tag: 'mo', text: '+' },
                    { tag: 'mn', text: '200,000' },
                    { tag: 'mo', text: '+' },
                    { tag: 'mn', text: '4,000' },
                    { tag: 'mo', text: '+' },
                    { tag: 'mn', text: '10' },
                    { tag: 'mo', text: '+' },
                    { tag: 'mn', text: '8' }
                  ]
                },
                textAlternative: 'Three billion five hundred million seven million two hundred thousand four thousand ten and eight, added together, equal three billion five hundred seven million two hundred four thousand eighteen.'
              },
              {
                id: 'rounding-explanation',
                type: 'paragraph',
                text: 'Rounding gives a number at a useful level of accuracy. To round to a chosen place, find the digit in that place and look at the digit immediately to its right. If that next digit is 5 or more, increase the rounding digit by one; if it is 4 or less, keep it unchanged. Decimal places count digits after the decimal point, while significant figures start counting at the first non-zero digit.'
              },
              {
                id: 'rounding-key-idea',
                type: 'key-idea',
                text: 'Always identify the required place first. The digit immediately to its right tells you whether to round up or keep the digit.'
              }
            ]
          },
          {
            id: 'check-your-understanding',
            title: 'Check your understanding',
            blocks: [
              {
                id: 'rounding-steps',
                type: 'list',
                ordered: true,
                items: [
                  'Underline the place you are rounding to.',
                  'Look at the digit immediately to its right.',
                  'Round up for 5–9; keep the digit for 0–4.',
                  'Replace the digits to the right with zeros when rounding a whole number.'
                ]
              },
              {
                id: 'place-value-quick-check',
                type: 'quick-check',
                prompt: 'What is the value of the 7 in 3,507,204,018?',
                options: [
                  { id: 'seven', text: '7' },
                  { id: 'seven-million', text: '7,000,000' },
                  { id: 'seven-hundred-million', text: '700,000,000' }
                ],
                correctOptionId: 'seven-million',
                explanation: 'The 7 is in the millions place, so its value is 7,000,000.'
              }
            ]
          }
        ]
      }
    ]
  });

  const lessons = deepFreeze([lesson]);

  function getLessons() {
    return lessons;
  }

  function getLessonById(id) {
    return lessons.find(item => item.id === id) || null;
  }

  function getCurriculumReference() {
    return curriculumReference;
  }

  return Object.freeze({
    getLessons,
    getLessonById,
    getCurriculumReference
  });
});
