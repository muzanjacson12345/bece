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
    summary: 'Build and explain quantities up to and greater than one billion using the exact NaCCA multi-base block values, graph sheets and isometric paper. Then connect the model to base-ten place value and expanded form. Rounding and significant figures are introduced in later lessons.',
    contentVersion: '0.1.0-draft',
    status: 'draft',
    learningOutcomes: [
      'Explain the relationship between cubes, rods, flats and large blocks in the NaCCA multi-base model.',
      'Determine how many 100,000,000 blocks make one billion and model quantities greater than one billion.',
      'Represent large quantities with labelled drawings, graph sheets and isometric paper.',
      'Connect grouped models to place value and expanded form.'
    ],
    priorKnowledge: 'Learners can read and write whole numbers, skip-count in tens, and multiply a whole number by 10. The lesson will revisit any of these ideas when they are needed.',
    estimatedMinutes: 75,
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
        title: 'Building a billion with multi-base blocks',
        sections: [
          {
            id: 'start-with-place-value',
            title: 'Why model a billion?',
            blocks: [
              {
                id: 'start-with-place-value-diagram',
                type: 'diagram',
                variant: 'tenfold-groups',
                title: 'Why the model grows by groups of ten',
                description: 'Ten small units can be exchanged for one unit of the next size; the total value stays equal.'
              },
              
              {
                id: 'why-model-a-billion',
                type: 'paragraph',
                text: 'Writing 1,000,000,000 is useful, but the digits alone do not show how the quantity is built. The NaCCA curriculum asks us to model quantities greater than one billion using graph sheets, isometric paper and multi-base blocks. We will first build exactly one billion, then add more to make a number greater than one billion.'
              },
              {
                id: 'model-purpose-key-idea',
                type: 'key-idea',
                text: 'A good mathematical model makes the value of each part clear. In this model, every large block represents 100,000,000.'
              },
              {
                id: 'start-with-groups',
                type: 'paragraph',
                text: 'Think about a familiar idea: ten ones can be grouped as one ten. Ten tens can be grouped as one hundred. The multi-base model uses the same repeated exchange, but each small piece now represents a much larger quantity.'
              }
            ]
          },
          {
            id: 'powers-of-ten',
            title: 'Meet the four multi-base pieces',
            blocks: [
              {
                id: 'powers-of-ten-diagram',
                type: 'diagram',
                variant: 'multi-base-hierarchy',
                title: 'Four linked sizes in the multi-base model',
                description: 'A cube is worth 100,000; each larger piece is ten times the value of the previous piece.'
              },
              
              {
                id: 'nacca-block-values-intro',
                type: 'paragraph',
                text: 'The NaCCA example gives each piece a fixed value. Read the pieces from smallest to largest. Each new piece is worth ten times the piece before it.'
              },
              {
                id: 'nacca-block-values',
                type: 'list',
                ordered: true,
                items: [
                  'One small cube represents 100,000.',
                  'One rod represents 10 cubes: 10 × 100,000 = 1,000,000.',
                  'One flat represents 10 rods: 10 × 1,000,000 = 10,000,000.',
                  'One large block represents 10 flats: 10 × 10,000,000 = 100,000,000.'
                ]
              },
              {
                id: 'one-block-cubes-example',
                type: 'worked-example',
                prompt: 'How many small cubes are represented by one large block?',
                steps: [
                  { id: 'cube-to-rod', text: 'One rod is made from 10 cubes.' },
                  { id: 'rod-to-flat', text: 'One flat is made from 10 rods, so it represents 10 × 10 = 100 cubes.' },
                  { id: 'flat-to-block', text: 'One large block is made from 10 flats, so it represents 10 × 100 = 1,000 cubes.' },
                  { id: 'block-value', text: 'The value of the large block is 1,000 × 100,000 = 100,000,000.' }
                ]
              },
              {
                id: 'tenfold-pattern',
                type: 'key-idea',
                text: 'Every exchange keeps the total value equal. Ten pieces of one size become one piece of the next size.'
              }
            ]
          },
          {
            id: 'build-one-billion',
            title: 'Build one billion, one block at a time',
            blocks: [
              {
                id: 'build-one-billion-diagram',
                type: 'diagram',
                variant: 'one-billion',
                title: 'Ten large blocks make one billion',
                description: 'Each large block represents 100,000,000, so ten equal blocks represent 1,000,000,000.'
              },
              
              {
                id: 'one-billion-block-intro',
                type: 'paragraph',
                text: 'We now know that one large block represents 100,000,000. Add one large block at a time. After each addition, ask: how much have I built, and how much more do I need to reach one billion?'
              },
              {
                id: 'one-billion-block-builder',
                type: 'multi-base-block-builder',
                unitValue: 100000000,
                maxBlocks: 15,
                label: 'Build one billion, then keep going to model a larger quantity.',
                initialBlocks: 0
              },
              {
                id: 'ten-blocks-worked-example',
                type: 'worked-example',
                prompt: 'How many large blocks make exactly one billion?',
                steps: [
                  { id: 'one-block-value', text: 'One large block represents 100,000,000.' },
                  { id: 'ten-block-groups', text: 'Ten large blocks represent 10 × 100,000,000.' },
                  { id: 'multiply-ten-blocks', text: '10 × 100,000,000 = 1,000,000,000.' },
                  { id: 'state-one-billion', text: 'Therefore, 10 large blocks make exactly one billion.' }
                ]
              },
              {
                id: 'one-billion-equation',
                type: 'math',
                mathml: {
                  tag: 'mrow',
                  children: [
                    { tag: 'mn', text: '10' },
                    { tag: 'mo', text: '×' },
                    { tag: 'mn', text: '100,000,000' },
                    { tag: 'mo', text: '=' },
                    { tag: 'mn', text: '1,000,000,000' }
                  ]
                },
                textAlternative: 'Ten multiplied by one hundred million equals one billion.'
              }
            ]
          },
          {
            id: 'model-greater-than-one-billion',
            title: 'Go beyond one billion',
            blocks: [
              {
                id: 'model-greater-than-one-billion-diagram',
                type: 'diagram',
                variant: 'beyond-one-billion',
                title: 'One billion plus three hundred million',
                description: 'Ten large blocks make one billion; three additional blocks make 300,000,000.'
              },
              
              {
                id: 'beyond-one-billion-explanation',
                type: 'paragraph',
                text: 'A quantity greater than one billion needs more than ten large blocks. For example, 1,200,000,000 is one billion and another 200,000,000. We can show the first billion with 10 blocks and the extra 200,000,000 with 2 more blocks.'
              },
              {
                id: 'one-point-two-billion-equation',
                type: 'math',
                mathml: {
                  tag: 'mrow',
                  children: [
                    { tag: 'mn', text: '1,000,000,000' },
                    { tag: 'mo', text: '+' },
                    { tag: 'mn', text: '200,000,000' },
                    { tag: 'mo', text: '=' },
                    { tag: 'mn', text: '1,200,000,000' }
                  ]
                },
                textAlternative: 'One billion plus two hundred million equals one billion two hundred million.'
              },
              {
                id: 'blocks-for-thirteen-hundred-million',
                type: 'quick-check',
                prompt: 'How many large blocks, each worth 100,000,000, model 1,300,000,000?',
                options: [
                  { id: 'ten-blocks', text: '10 blocks' },
                  { id: 'thirteen-blocks', text: '13 blocks' },
                  { id: 'thirty-blocks', text: '30 blocks' }
                ],
                correctOptionId: 'thirteen-blocks',
                explanation: 'Ten blocks make 1,000,000,000. Three more blocks make 300,000,000. Together, 13 blocks represent 1,300,000,000.',
                solutionVisual: {
                  type: 'multi-base-blocks',
                  unitValue: 100000000,
                  blockCount: 13,
                  firstGroupCount: 10
                }
              }
            ]
          },
          {
            id: 'draw-the-model',
            title: 'Draw the same model on paper',
            blocks: [
              {
                id: 'draw-the-model-diagram',
                type: 'diagram',
                variant: 'labelled-blocks',
                title: 'Label every block with its value',
                description: 'The labels carry the mathematical meaning; the drawing's physical size does not determine its value.'
              },
              
              {
                id: 'isometric-model-explanation',
                type: 'paragraph',
                text: 'You do not always need physical blocks. On graph sheets or isometric paper, draw the large blocks as equal, clearly labelled shapes. The drawing is a model: its label tells us that each shape represents 100,000,000. Do not rely on the size of the drawing to guess the value.'
              },
              {
                id: 'draw-model-steps',
                type: 'list',
                ordered: true,
                items: [
                  'Draw ten equal large-block shapes and label each one 100,000,000.',
                  'Group the ten shapes together and label the group 1,000,000,000.',
                  'To represent 1,200,000,000, draw two more equal shapes outside the first group.',
                  'Label the extra group 200,000,000 and write the total below the drawing.',
                  'Check that the drawing, the labels and the written number all describe the same quantity.'
                ]
              },
              {
                id: 'drawing-model-key-idea',
                type: 'key-idea',
                text: 'The drawing is only useful when every shape has a clear value and the groups can be counted accurately.'
              }
            ]
          },
          {
            id: 'other-ways-to-group',
            title: 'One amount can have different groupings',
            blocks: [
              {
                id: 'other-ways-to-group-diagram',
                type: 'diagram',
                variant: 'equivalent-groupings',
                title: 'Different groups, one total',
                description: 'Twenty groups of 200, ten groups of 100, eleven groups of 50 and one group of 10 total 5,560.'
              },
              
              {
                id: 'other-groupings-intro',
                type: 'paragraph',
                text: 'The curriculum also asks us to represent an amount in more than one way using multiples of 10, 50, 100 and 200. The pieces can change, but the total must stay the same.'
              },
              {
                id: 'five-thousand-five-hundred-sixty-example',
                type: 'worked-example',
                prompt: 'Represent 5,560 using groups of 200, 100, 50 and 10.',
                steps: [
                  { id: 'group-two-hundreds', text: '20 × 200 = 4,000.' },
                  { id: 'group-hundreds', text: '10 × 100 = 1,000.' },
                  { id: 'group-fifties', text: '11 × 50 = 550.' },
                  { id: 'group-tens', text: '1 × 10 = 10.' },
                  { id: 'sum-the-groups', text: '4,000 + 1,000 + 550 + 10 = 5,560.' }
                ]
              },
              {
                id: 'five-thousand-five-hundred-sixty-equation',
                type: 'math',
                mathml: {
                  tag: 'mrow',
                  children: [
                    { tag: 'mn', text: '20' }, { tag: 'mo', text: '×' }, { tag: 'mn', text: '200' },
                    { tag: 'mo', text: '+' }, { tag: 'mn', text: '10' }, { tag: 'mo', text: '×' }, { tag: 'mn', text: '100' },
                    { tag: 'mo', text: '+' }, { tag: 'mn', text: '11' }, { tag: 'mo', text: '×' }, { tag: 'mn', text: '50' },
                    { tag: 'mo', text: '+' }, { tag: 'mn', text: '1' }, { tag: 'mo', text: '×' }, { tag: 'mn', text: '10' },
                    { tag: 'mo', text: '=' }, { tag: 'mn', text: '5,560' }
                  ]
                },
                textAlternative: 'Twenty groups of two hundred, plus ten groups of one hundred, plus eleven groups of fifty, plus one group of ten, equals five thousand five hundred and sixty.'
              },
              {
                id: 'alternative-grouping',
                type: 'paragraph',
                text: 'There is another valid grouping: 15 × 200 + 20 × 100 + 10 × 50 + 6 × 10. It also equals 5,560. Different groupings are acceptable when every required denomination is used and the total is correct.'
              }
            ]
          },
          {
            id: 'reflect-on-the-model',
            title: 'Explain what your model proves',
            blocks: [
              {
                id: 'reflect-on-the-model-diagram',
                type: 'diagram',
                variant: 'model-to-number',
                title: 'Connect the model to the number',
                description: 'A correct model, numeral and explanation must describe the same quantity.'
              },
              
              {
                id: 'model-reflection',
                type: 'paragraph',
                text: 'Before moving on, explain the model aloud or in your own notes. A strong explanation names the value of one piece, explains how ten pieces are exchanged for the next unit, and shows how the total is built.'
              },
              {
                id: 'model-reflection-prompts',
                type: 'list',
                items: [
                  'Why does one rod represent 1,000,000?',
                  'Why do ten large blocks make one billion?',
                  'How would you show 1,500,000,000 with these blocks?',
                  'How can a drawing show the same value as the physical blocks?'
                ]
              },
              {
                id: 'model-reflection-key-idea',
                type: 'key-idea',
                text: 'A number model connects a written quantity to parts we can count, group and explain.'
              }
            ]
          }
        ]
      },
      {
        id: 'expanded-form-and-number-models',
        title: 'Connect the model to place value and expanded form',
        sections: [
          {
            id: 'expanded-form',
            title: 'Writing a number in expanded form',
            blocks: [
              {
                id: 'expanded-form-diagram',
                type: 'diagram',
                variant: 'expanded-form',
                title: 'Break a large number into place values',
                description: 'Expanded form adds the non-zero place values to rebuild the original number.'
              },
              
              {
                id: 'expanded-form-explanation',
                type: 'paragraph',
                text: 'Expanded form writes a number as the sum of the values of its digits. For 3,507,204,018, the non-zero digits contribute three billion, five hundred million, seven million, two hundred thousand, four thousand, ten and eight.'
              },
              {
                id: 'large-number-place-value-explorer',
                type: 'place-value-explorer',
                number: '3507204018',
                label: 'Explore the value of each digit in 3,507,204,018.'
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
                textAlternative: 'Three billion five hundred seven million two hundred four thousand eighteen equals three billion plus five hundred million plus seven million plus two hundred thousand plus four thousand plus ten plus eight.'
              },
              {
                id: 'large-number-modeling-note',
                type: 'paragraph',
                text: 'A place-value chart can also help us model a quantity greater than one billion. The block model, a labelled drawing and the expanded numeral should all represent the same total.'
              },
              {
                id: 'number-modeling-key-idea',
                type: 'key-idea',
                text: 'Different representations are useful when they reveal the same mathematical structure and can be connected clearly.'
              }
            ]
          },
          {
            id: 'check-your-understanding',
            title: 'Check your understanding',
            blocks: [
              {
                id: 'check-your-understanding-diagram',
                type: 'diagram',
                variant: 'number-groups',
                title: 'Read a large number in groups of three',
                description: 'Separate digits into groups of three and read each group using its place name.'
              },
              
              {
                id: 'future-curriculum-scope',
                type: 'paragraph',
                text: 'This lesson begins with modelling large quantities and connecting them to place value. Rounding to decimal places and significant figures will be taught in later lessons with their own worked examples and checks.'
              },
              {
                id: 'large-number-reading-steps',
                type: 'list',
                ordered: true,
                items: [
                  'Start at the right and separate the digits into groups of three.',
                  'Name each group using its place label: ones, thousands, millions or billions.',
                  'Skip a group when all its digits are zero.',
                  'Read the non-zero groups from largest to smallest.'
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
