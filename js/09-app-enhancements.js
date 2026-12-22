
(() => {
  const subjects=["social","arts","maths","computing","rme","integratedScience","french","careerTechnology"];
  const labels={social:"Social Studies",arts:"Creative Arts",maths:"Mathematics",computing:"Computing",rme:"Religious & Moral Education",integratedScience:"Integrated Science",french:"French",careerTechnology:"Career Technology"};
  Object.assign(SUBJECT_LABEL,labels);
  questionsDB.careerTechnology=questionsDB.careerTechnology||[];
  const stems=[
    q=>q,
    q=>"Select the best answer: "+q,
    q=>"A learner is asked in class: "+q+" Which option is correct?",
    q=>"During revision, what is the correct response to: "+q,
    q=>"Choose the answer that correctly completes this question: "+q,
    q=>"Which option should be selected for this question: "+q,
    q=>"In a BECE practice exercise, the question is: "+q+" Which answer is right?",
    q=>"Test your understanding. "+q,
    q=>"Which response correctly answers: "+q,
    q=>"A student checks their notes and asks: "+q+" Choose the accurate answer."
  ];
  const expand=(facts)=>{const chosen=facts.length<=20?facts:Array.from({length:20},(_,i)=>facts[Math.floor(i*facts.length/20)]);return chosen.flatMap(f=>stems.map(stem=>[f[0],stem(f[1]),f[2],f[3],f[4],"Read the key words, compare the options and check the explanation."]));};
  const ctFacts=[
    ["Safety","What should a learner do before using a workshop tool?","Check that it is suitable and safe to use",["Use it without checking","Throw it to a friend","Remove its safety guard"],"Inspect tools and follow instructions before use."],
    ["Safety","What is the purpose of personal protective equipment?","To reduce exposure to workplace hazards",["To decorate the workshop","To replace training","To make tools heavier"],"PPE such as goggles and aprons helps protect the user."],
    ["Safety","What should be done if an electrical cable is damaged?","Stop using the equipment and report it",["Touch the exposed wire","Pour water on it","Continue working"],"Damaged electrical equipment must not be used."],
    ["Safety","Why should workshop floors be kept tidy and dry?","To prevent slips, trips and falls",["To make the room darker","To hide tools","To increase noise"],"Good housekeeping reduces common accidents."],
    ["Safety","How should scissors be passed to another person?","Handle-first with the blades closed",["Thrown across the room","With blades pointing forward","Left open on a chair"],"Passing tools carefully helps prevent injury."],
    ["Design","What is the first step in solving a design problem?","Identify the need or problem",["Start painting immediately","Buy every material","Ignore the user"],"A designer first understands the need and the intended user."],
    ["Design","Why is a sketch made before constructing a product?","To plan the shape, parts and appearance",["To avoid measuring","To waste materials","To replace testing"],"A sketch communicates the design idea."],
    ["Design","What is a prototype?","An early model used to test a design",["A finished product in a shop","A kind of glue","A safety sign"],"A prototype helps test function and identify improvements."],
    ["Measurement","Which instrument measures a short length?","A ruler or measuring tape",["A paintbrush","A saw","A mixing bowl"],"Use a measuring tool suited to the size and accuracy needed."],
    ["Measurement","Which unit is suitable for the length of a small object?","Centimetre",["Litre","Kilogram","Degree Celsius"],"Centimetres are commonly used for small lengths."],
    ["Tools","Which tool is used to drive a nail into wood?","Hammer",["Spanner","Sewing needle","Sieve"],"A hammer is used for striking and driving nails."],
    ["Tools","Which tool tightens or loosens a nut?","Spanner",["Paint roller","Hand saw","Measuring jug"],"A spanner grips a nut or bolt head."],
    ["Tools","What is a saw mainly used for in woodworking?","Cutting wood",["Polishing cloth","Measuring temperature","Joining wires"],"A saw has a toothed blade designed for cutting."],
    ["Materials","Why is copper commonly used for electrical wires?","It conducts electricity well",["It is an electrical insulator","It dissolves in water","It is transparent"],"Copper is a good electrical conductor and can be drawn into wire."],
    ["Materials","Why is rubber used to cover many electrical wires?","It is an electrical insulator",["It is a metal","It attracts water","It produces electricity"],"Rubber helps prevent current from passing to the user."],
    ["Materials","Which material from trees is commonly used to make furniture?","Wood",["Glass","Clay only","Cotton fibre"],"Wood is widely used for furniture and construction."],
    ["Woodwork","What is sanding used for?","Smoothing a wooden surface",["Making wood wet","Measuring angles","Cutting metal"],"Abrasive paper removes roughness from wood."],
    ["Woodwork","Why is a joint used in a wooden product?","To connect pieces of wood",["To colour the wood","To measure its weight","To sharpen a saw"],"Joints hold wooden components together."],
    ["Metalwork","What is corrosion?","Gradual damage caused by a chemical reaction with the environment",["Polishing wood","Weaving cloth","Drying food"],"Rusting is a common form of corrosion in iron."],
    ["Metalwork","Which action can help prevent iron from rusting?","Apply paint or another protective coating",["Leave it wet","Scratch off its coating","Store it in salty water"],"A protective coating reduces contact with water and oxygen."],
    ["Textiles","What is a fibre?","A thin strand used to make yarn or fabric",["A hammer","A cooking pot","A metal fastener"],"Fibres are the basic strands used to make yarn and fabric."],
    ["Textiles","What is weaving?","Interlacing lengthwise and crosswise yarns to make fabric",["Cutting wood into boards","Heating water","Joining metal with bolts"],"Weaving crosses warp and weft yarns."],
    ["Textiles","Which tool is used to sew fabric by hand?","Needle",["Spanner","Chisel","Trowel"],"A needle carries thread through fabric."],
    ["Food & nutrition","Which nutrient is a main source of energy?","Carbohydrate",["Vitamin C only","Water only","Mineral salts only"],"Carbohydrates provide energy for daily activities."],
    ["Food hygiene","Why should hands be washed before preparing food?","To reduce the spread of germs",["To make food sweeter","To change food colour","To remove all nutrients"],"Handwashing helps prevent food contamination."],
    ["Food preparation","Which method cooks food using hot water vapour?","Steaming",["Freezing","Drying","Refrigerating"],"Steaming uses vapour from heated water."],
    ["Nutrition","What does a balanced diet provide?","Different nutrients in suitable amounts",["Only one kind of food","Only sugar","No water"],"A balanced diet supports growth, health and energy needs."],
    ["Food safety","What is food contamination?","The presence of harmful substances or germs in food",["Correct food storage","Washing clean plates","Weighing ingredients"],"Contamination can make food unsafe to eat."],
    ["Agriculture","What is compost?","Decayed organic matter used to improve soil",["A metal tool","A plastic fibre","A type of fuel"],"Compost adds organic matter to soil."],
    ["Agriculture","Why are weeds removed from crop fields?","They compete with crops for water, light and nutrients",["They make all crops grow faster","They produce tools","They replace rainfall"],"Weeds compete with crops for resources."],
    ["Enterprise","Who is an entrepreneur?","A person who organises a business and takes calculated risks",["A person who never plans","A person who only buys for personal use","A person who avoids decisions"],"Entrepreneurs identify opportunities and organise resources."],
    ["Enterprise","Why should a business record sales and expenses?","To understand income, costs and profit",["To make customers wait","To hide every transaction","To avoid planning"],"Records help a business monitor performance."],
    ["Energy","Which of these is a renewable energy source?","Sunlight",["Coal","Petroleum","Natural gas"],"Sunlight is naturally replenished."],
    ["Energy","What is one safe way to save electricity at home?","Switch off lights when they are not needed",["Leave appliances on","Touch exposed wires","Overload sockets"],"Switching off unused lights reduces energy waste."],
    ["Environment","Why should workshop waste be sorted?","To support safe disposal and recycling",["To mix all waste together","To block drains","To increase pollution"],"Sorting separates reusable, recyclable and hazardous materials."],
    ["Finishing","Why is a finish applied to a wooden product?","To improve appearance and protect the surface",["To make it impossible to measure","To weaken every joint","To turn it into cloth"],"Finishes can protect surfaces and improve appearance."],
    ["First aid","What is the first sensible action after a workshop accident?","Stop the activity and alert the teacher",["Hide the accident","Continue using the machine","Crowd around the injured person"],"Stop work and get a responsible adult or trained first aider."],
    ["Quality","Why should a finished product be tested?","To check that it is safe and works as intended",["To make it heavier","To avoid feedback","To damage it"],"Testing checks function, quality and safety."],
    ["Consumers","What should a buyer consider when choosing a product?","Quality, safety, usefulness and price",["Only the colour","Only the package size","Only the seller's name"],"Consumers compare important features before buying."]
  ];
  
  addExtraBank("careerTechnology","ct",expand(ctFacts),1);
  if(questionsDB.careerTechnology.length!==200) throw new Error("Career Technology bank must contain 200 questions.");
  
  questionsDB.careerTechnology.forEach(q=>questionIndex.set(q.id,{...q,subject:"careerTechnology"}));
  globalThis.questionsDB=questionsDB;

  notesDB.careerTechnology = [];

  notesDB.maths = [];
  notesDB.computing = [];
  notesDB.rme = [];
  notesDB.integratedScience = [];
  notesDB.french = [];
  const flash=document.getElementById("flash-subject");
  if(flash){if(![...flash.options].some(o=>o.value==="careerTechnology"))flash.add(new Option("Career Technology","careerTechnology"));}
  Setup.subjects=["social"];Setup.subjectCount=1;Setup.topic="all";
  const ensureSelection=()=>{if(!Array.isArray(Setup.subjects))Setup.subjects=[];Setup.subject=Setup.subjects[0]||"social";};
  const subjectLimit=()=>Setup.subjectCount==="multiple"?subjects.length:Number(Setup.subjectCount||1);
  Setup.selectedCount=subjectLimit;
  const subjectChoiceValid=()=>Setup.subjectCount==="multiple"?Setup.subjects.length>=2:Setup.subjects.length===subjectLimit();
  Setup.open=function(subject){if(subject&&subjects.includes(subject)){this.subjects=[subject];this.subject=subject;this.subjectCount=1;}else{ensureSelection();}this.topic="all";navigate("setup");};
  Setup.pool=function(){ensureSelection();const topic=document.getElementById("topic-sel").value||"all";return this.subjects.flatMap(sub=>(questionsDB[sub]||[]).filter(q=>topic==="all"||q.topic===topic));};
  Setup.allPool=function(){ensureSelection();return this.subjects.flatMap(sub=>questionsDB[sub]||[]);};
  Setup.renderSubject=function(){
    ensureSelection();
    const countBox=document.getElementById("quiz-subject-count");
    if(countBox&&!countBox.dataset.ready){
      [1,2,3,4,5,"multiple"].forEach(n=>{
        const btn=document.createElement("button");
        btn.type="button";btn.className="length-option";
        btn.textContent=n==="multiple"?"Multi":String(n);
        btn.dataset.subjectCount=String(n);
        btn.setAttribute("aria-label",n==="multiple"?"Choose multiple subjects":("Choose "+n+" "+(n===1?"subject":"subjects")));
        btn.title=btn.getAttribute("aria-label");
        btn.addEventListener("click",()=>{
          const changed=this.subjectCount!==n;
          this.subjectCount=n;
          const max=n==="multiple"?subjects.length:Number(n);
          if(this.subjects.length>max)this.subjects=this.subjects.slice(0,max);
          this.topic="all";
          this.renderSubject();
          if(changed)replayMotion(btn,"motion-setup-count-selected");
        });
        countBox.append(btn);
      });
      countBox.dataset.ready="1";
    }
    const max=subjectLimit(),selected=this.subjects.length,multiple=this.subjectCount==="multiple";
    document.querySelectorAll("[data-setup-sub]").forEach(btn=>{
      const active=this.subjects.includes(btn.dataset.setupSub);
      btn.setAttribute("aria-pressed",String(active));
      btn.disabled=!active&&selected>=max;
    });
    document.querySelectorAll("[data-subject-count]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.subjectCount===String(this.subjectCount))));
    countBox?.querySelectorAll("button").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.subjectCount===String(this.subjectCount))));
    const hint=document.getElementById("quiz-subject-hint");
    if(hint)hint.textContent=multiple?("2 or more · "+selected+" selected"):(selected+"/"+max+" selected");
    const start=document.getElementById("setup-start");
    if(start)start.disabled=!subjectChoiceValid();
    const multi=selected>1;
    document.getElementById("topic-label").hidden=multi;
    document.getElementById("topic-sel").hidden=multi;
    document.getElementById("setup-pool").hidden=multi;
    this.topic=multi?"all":(this.topic||"all");
    const counts={};this.allPool().forEach(q=>counts[q.topic]=(counts[q.topic]||0)+1);
    const sel=document.getElementById("topic-sel");
    sel.replaceChildren(new Option("All topics ("+this.allPool().length+")","all"),...Object.keys(counts).sort().map(t=>new Option(t+" ("+counts[t]+")",t)));
    sel.value=!multi&&this.topic&&counts[this.topic]?this.topic:"all";
    this.update();
  };
  Setup.update=function(){
    const sel=document.getElementById("topic-sel");
    this.topic=sel.value||"all";
    const count=this.pool().length;
    document.getElementById("setup-pool").textContent=count+" questions available in this selection";
    const lengths=[5,10,20,40,60,100,200,0];
    if(this.length&&this.length>=count)this.length=0;
    const box=document.getElementById("length-buttons");
    box.replaceChildren();
    lengths.forEach(n=>{
      if(n&&n>=count)return;
      const btn=document.createElement("button");
      btn.type="button";btn.className="length-option";btn.textContent=n?String(n):"All "+count;
      btn.dataset.setupLength=String(n);
      btn.setAttribute("aria-pressed",String(n===this.length));
      btn.addEventListener("click",()=>{
        const changed=Setup.length!==n;
        Setup.length=n;Setup.update();
        if(changed)replayMotion(document.querySelector('#length-buttons [data-setup-length="'+n+'"]'),"motion-setup-length-selected");
      });
      box.append(btn);
    });
    document.querySelectorAll("[data-mode]").forEach(btn=>btn.setAttribute("aria-checked",String(btn.dataset.mode===this.mode)));
    const total=Math.min(this.length||count,count),secs=total*40;
    document.getElementById("mode-description").textContent=this.mode==="exam"
      ?"Timed mock: "+Math.floor(secs/60)+" min "+(secs%60?secs%60+" sec ":"")+"for "+total+" questions. Explanations appear when you finish."
      :"Practice: no timer. See explanations after answers and use hints when you need them.";
  };
  Setup.start=function(){
    ensureSelection();
    if(!subjectChoiceValid()){
      toast(this.subjectCount==="multiple"?"Choose at least two subjects.":"Choose exactly "+subjectLimit()+" subjects.");
      return;
    }
    const pool=this.pool();
    if(!pool.length){toast("There are no questions in this selection yet.");return;}
    const label=this.subjects.map(s=>labels[s]).join(" + ");
    Quiz.start({pool,length:this.length,mode:this.mode,subject:this.subjects.length===1?this.subjects[0]:"mixed",label:label+(this.topic!=="all"?" · "+this.topic:"")});
  };
  document.addEventListener("click",event=>{
    const one=event.target.closest("[data-setup-sub]");
    if(!one||one.disabled)return;
    ensureSelection();
    const key=one.dataset.setupSub;
    const max=subjectLimit();
    const changed=Setup.subjects.includes(key)||Setup.subjects.length<max;
    if(Setup.subjects.includes(key)){
      Setup.subjects=Setup.subjects.filter(x=>x!==key);
    }else if(Setup.subjects.length<max){
      Setup.subjects.push(key);
    }
    Setup.subject=Setup.subjects[0]||"social";
    Setup.topic="all";
    Setup.renderSubject();
    if(changed)replayMotion(one,"motion-setup-subject-selected");
  });
  // Discard completion IDs for the revision notes that were retired in this clean restart.
  if (!Object.values(notesDB).some(items => Array.isArray(items) && items.length) && studied.size) {
    studied.clear();
    store.set("bece_studied", []);
  }
  Home.render();
})();
