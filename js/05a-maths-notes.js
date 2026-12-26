// Mathematics revision notes and the NaCCA B7–B9 curriculum index.
// Loaded after 03-revision-notes.js so this file can add the new Maths subject
// without replacing or mutating the existing Social Studies and Creative Arts lessons.

window.MathsCurriculum = {
  grades: [
    { id: 'jhs1', label: 'JHS 1', basic: 'B7', standardCount: 19 },
    { id: 'jhs2', label: 'JHS 2', basic: 'B8', standardCount: 18 },
    { id: 'jhs3', label: 'JHS 3', basic: 'B9', standardCount: 17 },
  ],
  strands: [
    {
      id: 'number',
      label: 'Number',
      subStrands: [
        { id: 'number-numeration-systems', label: 'Number and Numeration Systems', standards: [1, 2, 2] },
        { id: 'number-operations', label: 'Number Operations', standards: [3, 3, 3] },
        { id: 'fractions-decimals-percentages', label: 'Fractions, Decimals and Percentages', standards: [3, 1, 1] },
        { id: 'ratios-proportion', label: 'Ratios and Proportion', standards: [1, 1, 1] },
      ],
    },
    {
      id: 'algebra',
      label: 'Algebra',
      subStrands: [
        { id: 'patterns-relations', label: 'Patterns and Relations', standards: [1, 1, 1] },
        { id: 'algebraic-expressions', label: 'Algebraic Expressions', standards: [1, 1, 1] },
        { id: 'variables-equations', label: 'Variables and Equations', standards: [1, 1, 1] },
      ],
    },
    {
      id: 'geometry-measurement',
      label: 'Geometry and Measurement',
      subStrands: [
        { id: 'shapes-space', label: 'Shapes and Space', standards: [2, 2, 1] },
        { id: 'measurement', label: 'Measurement', standards: [2, 2, 2] },
        { id: 'position-transformation', label: 'Position and Transformation', standards: [1, 1, 1] },
      ],
    },
    {
      id: 'handling-data',
      label: 'Handling Data',
      subStrands: [
        { id: 'data', label: 'Data', standards: [2, 2, 2] },
        { id: 'chance-probability', label: 'Chance or Probability', standards: [1, 1, 1] },
      ],
    },
  ],
  gradeIndex(gradeId) {
    return this.grades.findIndex(grade => grade.id === gradeId);
  },
  strand(strandId) {
    return this.strands.find(strand => strand.id === strandId) || null;
  },
};

// These are newly authored revision lessons, not relabelled quiz questions.
// The curriculum references follow NaCCA's Mathematics CCP B7–B9, September 2020.
notesDB.maths = [
  {
    id: 'maths-b7-number-place-value-large-numbers',
    level: 'jhs1',
    levelLabel: 'JHS 1 (Basic 7)',
    strand: 'Number · Number and Numeration Systems',
    topic: 'Place value, large numbers and rounding',
    icon: '🔢',
    readTime: '8 min read',
    becePriority: 'high',
    summary: 'Understand the value of each digit in very large numbers, compare quantities, and round whole numbers and decimals accurately.',
    curriculum: {
      grade: 'jhs1',
      strandId: 'number',
      subStrandId: 'number-numeration-systems',
      topicId: 'place-value-and-rounding',
      topicTitle: 'Number representation and rounding',
      lessonId: 'place-value-large-numbers',
      standardCodes: ['B7.1.1.1'],
      indicatorCodes: ['B7.1.1.1.1', 'B7.1.1.1.2', 'B7.1.1.1.3', 'B7.1.1.1.4', 'B7.1.1.1.5'],
    },
    learningObjectives: [
      'Explain the difference between a digit’s face value and its place value.',
      'Read, write, partition and compare whole numbers beyond one billion.',
      'Round whole numbers and decimals to a stated place or number of significant figures.',
      'Explain why an estimate is reasonable and check an answer for accuracy.',
    ],
    glossary: [
      { term: 'Digit', definition: 'One of the symbols 0 to 9 used to write numbers.' },
      { term: 'Face value', definition: 'The digit itself, whatever position it occupies.' },
      { term: 'Place value', definition: 'The value a digit represents because of its position in a number.' },
      { term: 'Expanded form', definition: 'A way of writing a number as the sum of the values of its digits.' },
      { term: 'Significant figures', definition: 'The meaningful digits in a number, counted from its first non-zero digit.' },
    ],
    commonMistakes: [
      { mistake: 'Giving the digit instead of its place value.', correction: 'Name the position first. In 6,305, the digit 3 has face value 3 but place value 300.' },
      { mistake: 'Comparing large numbers from the right-hand side.', correction: 'Compare the number of digits, then compare from the left and stop at the first different digit.' },
      { mistake: 'Rounding by looking at the wrong digit.', correction: 'Circle the required place, then inspect only the digit immediately to its right.' },
      { mistake: 'Confusing decimal places with significant figures.', correction: 'Decimal places start after the decimal point; significant figures start at the first non-zero digit.' },
    ],
    sections: [
      {
        title: '1. What place value means',
        theory: 'A digit does not have one fixed value. Its value depends on the position it occupies. In the number 4,582, the digit 4 means 4,000 because it is in the thousands place, while 5 means 500 because it is in the hundreds place. Each place to the left is ten times the place immediately to its right.',
        points: [
          '**Face value** is the digit itself. In 6,305, the face value of 3 is 3.',
          '**Place value** is the value given to a digit by its position. In 6,305, the place value of 3 is 300.',
          'Moving one place left multiplies the place value by 10; moving one place right divides it by 10.',
          'Large whole numbers are grouped in threes from the right: units, thousands, millions, then billions.',
        ],
        table: {
          caption: 'Place-value positions in 3,482,615,907',
          headers: ['Digit group', 'Value'],
          rows: [
            ['3 billions', '3,000,000,000'],
            ['482 millions', '482,000,000'],
            ['615 thousands', '615,000'],
            ['907 units', '907'],
          ],
        },
        quickCheck: {
          question: 'What is the place value of 7 in 5,274,000?',
          answer: '70,000. The 7 is in the ten-thousands position.',
        },
        examTip: 'When a question asks for the value of a digit, include its place value. Do not give only the digit.',
      },
      {
        title: '2. Reading, writing and modelling large numbers',
        theory: 'Read a large number in groups of three digits, starting from the right. Say each group, then name its group (thousands, millions or billions). A place-value chart or grouped blocks can help you see how the quantity is built. The B7 curriculum asks learners to model quantities beyond one billion using diagrams and multi-base materials.',
        points: [
          'Separate groups with commas to make long numbers easier to read.',
          'For 2,406,015,008, read: two billion, four hundred and six million, fifteen thousand and eight.',
          'A number can be represented in different ways by combining place-value amounts.',
          'For example, 5,560 = 5,000 + 500 + 60, or 20 × 200 + 10 × 100 + 11 × 50 + 1 × 10.',
        ],
        quickCheck: {
          question: 'How many millions are there in 3,000,000,000?',
          answer: '3,000 millions, because 3,000,000,000 ÷ 1,000,000 = 3,000.',
        },
        examTip: 'Keep every zero in its correct position when writing a number in figures. A missing zero changes the value.',
      },
      {
        title: '3. Comparing and ordering large numbers',
        theory: 'To compare two whole numbers, first compare how many digits they have. The number with more digits is greater. If they have the same number of digits, compare from the left and stop at the first place where the digits are different.',
        points: [
          'The symbols are **greater than (>)**, **less than (<)** and **equal to (=)**.',
          'Example: 1,300,850,700 > 1,295,800,700 because 1,300 million is greater than 1,295 million.',
          'To order several numbers, compare them using the same left-to-right method.',
        ],
        quickCheck: {
          question: 'Which is greater: 5,223,487,637 or 5,113,487,637?',
          answer: '5,223,487,637. The first different group after 5 billion is 223 million, which is greater than 113 million.',
        },
        examTip: 'Do not compare only the final digits. Start with the leftmost digit and work to the right.',
      },
      {
        title: '4. Rounding whole numbers',
        theory: 'Rounding gives an approximate value that is easier to read or use. Find the place you are rounding to, then look at the digit immediately to its right. If that digit is 5, 6, 7, 8 or 9, increase the rounding digit by one. If it is 0, 1, 2, 3 or 4, leave the rounding digit unchanged. Replace all digits to the right with zeros.',
        points: [
          'Example: 1,879,653 rounded to the nearest hundred thousand is 1,900,000.',
          'Example: 1,879,653 rounded to the nearest ten thousand is 1,880,000.',
          'Rounding **up**, **down** and **off** are different instructions. Follow the exact wording in the question.',
        ],
        quickCheck: {
          question: 'Round 486,372 to the nearest thousand.',
          answer: '486,000. The hundreds digit is 3, so the thousands digit stays the same.',
        },
        examTip: 'Write the place you are rounding to before doing the calculation. This helps you identify the correct digit to inspect.',
      },
      {
        title: '5. Decimal places and significant figures',
        theory: 'A decimal place counts digits after the decimal point. One decimal place keeps one digit after the point; two decimal places keep two. Significant figures begin at the first non-zero digit and count from there. Zeros between non-zero digits are significant, while leading zeros are placeholders.',
        points: [
          '486.3685 to 2 decimal places is 486.37 because the third decimal digit is 8.',
          '0.360 has 3 significant figures: 3, 6 and the final 0.',
          '7.021 has 4 significant figures: the zero between 7 and 2 counts.',
          'Keep the requested number of digits and use zeros where needed to show the place value.',
        ],
        quickCheck: {
          question: 'Round 78.4604783 to 3 decimal places.',
          answer: '78.460. The fourth decimal digit is 4, so the third decimal digit remains unchanged.',
        },
        examTip: 'Decimal places and significant figures are not the same. Check which one the question asks for before rounding.',
      },
      {
        title: '6. Recap and self-check',
        theory: 'You should now be able to explain face value and place value, read and represent very large numbers, compare and order them, and round whole numbers and decimals to a stated accuracy.',
        points: [
          'A digit’s position determines its place value.',
          'Compare large numbers from left to right.',
          'For ordinary rounding, inspect the digit immediately after the required place.',
          'Significant figures start at the first non-zero digit; decimal places start at the decimal point.',
        ],
        quickCheck: {
          question: 'A town has a population of 2,846,655. What is this population rounded to the nearest ten thousand?',
          answer: '2,850,000. The thousands digit is 6, so the ten-thousands digit (4) increases to 5.',
        },
      },
    ],
  },
  {
    id: 'maths-b7-number-operations-powers-of-ten-mental-strategies',
    level: 'jhs1',
    levelLabel: 'JHS 1 (Basic 7)',
    strand: 'Number · Number Operations',
    topic: 'Powers of ten and mental mathematics',
    icon: '🧠',
    readTime: '9 min read',
    becePriority: 'high',
    summary: 'Multiply and divide whole numbers and decimals by powers of ten, use number properties to calculate mentally, and solve everyday number problems.',
    curriculum: {
      grade: 'jhs1',
      strandId: 'number',
      subStrandId: 'number-operations',
      topicId: 'mental-mathematics-powers-of-ten',
      topicTitle: 'Mental calculation and number properties',
      lessonId: 'powers-of-ten-mental-maths',
      standardCodes: ['B7.1.2.1'],
      indicatorCodes: ['B7.1.2.1.1', 'B7.1.2.1.2', 'B7.1.2.1.3'],
    },
    learningObjectives: [
      'Multiply and divide whole numbers and decimals by 10, 100 and 1,000.',
      'Explain how multiplying or dividing by a power of ten changes place value.',
      'Use halving and doubling and the distributive property to calculate mentally.',
      'Choose a sensible mental strategy for a short everyday word problem.',
    ],
    glossary: [
      { term: 'Power of ten', definition: 'A number made by multiplying 10 by itself one or more times, such as 10, 100 or 1,000.' },
      { term: 'Benchmark fraction', definition: 'A familiar fraction, such as one-half, one-quarter or one-tenth, that helps you estimate or calculate.' },
      { term: 'Distributive property', definition: 'A rule that lets you multiply a number by each part inside brackets, for example 7 × (10 + 5).' },
      { term: 'Mental mathematics', definition: 'Working out a calculation using number relationships and strategies, often without writing every step.' },
    ],
    commonMistakes: [
      { mistake: 'Adding zeros to every number when multiplying by 10 or 100.', correction: 'Use place value. This works neatly for whole numbers, but decimals need their digits to be regrouped into new place-value positions.' },
      { mistake: 'Moving digits without checking the direction.', correction: 'Multiplication by 10 makes the number ten times as large; division by 10 makes it one-tenth as large.' },
      { mistake: 'Halving only one factor when using doubling and halving.', correction: 'Double one factor and halve the other. The product stays the same because one change balances the other.' },
      { mistake: 'Expanding brackets but forgetting to multiply every term.', correction: 'Multiply the outside number by each term inside the brackets, then add or subtract the results.' },
    ],
    sections: [
      {
        title: '1. Multiplying by powers of ten',
        theory: 'Our number system is based on groups of ten. When a number is multiplied by 10, each digit has a value ten times greater, so it occupies the next place to the left. Multiplying by 100 moves the value two places to the left; multiplying by 1,000 moves it three places to the left. Think about the place-value positions rather than simply attaching zeros.',
        points: [
          '4,582 × 10 = 45,820.',
          '4,582 × 100 = 458,200.',
          '3.76 × 10 = 37.6, and 3.76 × 100 = 376.',
          'The value of the number becomes 10, 100 or 1,000 times greater.',
        ],
        example: 'Calculate 6.305 × 100. Each digit takes a place two positions to the left: 6.305 × 100 = 630.5.',
        quickCheck: { question: 'Calculate 12.48 × 1,000.', answer: '12,480. Multiplying by 1,000 makes the number one thousand times as large.' },
        examTip: 'Check the size of your answer. Multiplication by 100 should make a positive number much larger, not smaller.',
      },
      {
        title: '2. Dividing by powers of ten',
        theory: 'Division by 10, 100 or 1,000 makes a number smaller. Each digit takes a place to the right for every factor of ten you divide by. Dividing by 10 is also the same as multiplying by one-tenth (1/10). Dividing by 100 is the same as multiplying by one-hundredth (1/100).',
        points: [
          '4,582 ÷ 10 = 458.2.',
          '4,582 ÷ 100 = 45.82.',
          '37.6 ÷ 10 = 3.76.',
          'A zero may be needed to hold a place, as in 5 ÷ 100 = 0.05.',
        ],
        steps: [
          'Write the original number and identify the divisor.',
          'Count how many factors of ten are in the divisor.',
          'Regroup each digit into a place that many positions to the right.',
          'Use zero as a placeholder if a place has no digit.',
          'Estimate to check that the answer is smaller than the original number.',
        ],
        quickCheck: { question: 'Calculate 8.4 ÷ 100.', answer: '0.084. Dividing by 100 makes the value one hundred times smaller.' },
      },
      {
        title: '3. Use halving and doubling',
        theory: 'Sometimes you can make multiplication easier by doubling one factor and halving the other. The product stays the same because one factor becomes twice as large while the other becomes half as large.',
        points: [
          '28 × 5 can be changed to 14 × 10 = 140.',
          '125 × 4 can be worked out as 250 × 2 = 500.',
          'Choose a pair of factors that is easier to calculate mentally.',
        ],
        example: 'Work out 36 × 5. Half 36 to get 18 and double 5 to get 10. Then 18 × 10 = 180.',
        quickCheck: { question: 'Use halving and doubling to calculate 48 × 5.', answer: '24 × 10 = 240.' },
        examTip: 'The product stays equal only when one factor is doubled and the other is halved.',
      },
      {
        title: '4. Use the distributive property',
        theory: 'The distributive property allows you to split a number into easier parts. Multiply each part separately, then combine the answers. This is useful when a number is close to a multiple of ten.',
        points: [
          '7 × 15 = 7 × (10 + 5) = 70 + 35 = 105.',
          '18 × 6 = (20 − 2) × 6 = 120 − 12 = 108.',
          '8 × 99 = 8 × (100 − 1) = 800 − 8 = 792.',
        ],
        steps: [
          'Choose a nearby easy number or split one factor into parts.',
          'Put the parts inside brackets.',
          'Multiply the other factor by every part.',
          'Add or subtract the partial products.',
          'Check the result with an estimate.',
        ],
        quickCheck: { question: 'Calculate 6 × 19 using a nearby multiple of ten.', answer: '6 × (20 − 1) = 120 − 6 = 114.' },
      },
      {
        title: '5. Apply mental mathematics to everyday problems',
        theory: 'A word problem gives information in a situation. Identify what is being asked, choose the operation, and use a strategy that makes the calculation manageable. Keep units and money values clear.',
        example: 'Three bags of rice each contain 5 kg. If rice costs GH₵2 per kilogram, the total cost is 3 × 5 × 2 = GH₵30.',
        points: [
          'One dozen eggs means 12 eggs. At 80 pesewas (GH₵0.80) each, the total is 12 × GH₵0.80 = GH₵9.60.',
          'One metre is 100 centimetres. A 100 cm string can be divided into four 25 cm pieces.',
          'Estimate first. If 3 bags each cost about GH₵10, a total near GH₵30 is reasonable.',
        ],
        quickCheck: { question: 'A shop sells 4 exercise books at GH₵3 each. What is the total cost?', answer: '4 × GH₵3 = GH₵12.' },
        examTip: 'Underline the quantities and units in a word problem. Decide whether you need to add, subtract, multiply or divide before calculating.',
      },
      {
        title: '6. Recap and self-check',
        theory: 'You can now use place-value relationships to multiply and divide by powers of ten, and choose mental strategies such as halving and doubling or splitting a number into easier parts.',
        points: [
          'Multiplying by a power of ten makes a number larger by that factor.',
          'Dividing by a power of ten makes a number smaller by that factor.',
          'Halving one factor and doubling the other keeps the product unchanged.',
          'The distributive property means multiplying every part inside the brackets.',
          'Word problems need a suitable operation, sensible units and an estimate.',
        ],
        quickCheck: { question: 'Calculate 2.45 × 100, then explain why the answer is larger.', answer: '245. Multiplication by 100 makes the value one hundred times greater.' },
      },
    ],
  },
];
