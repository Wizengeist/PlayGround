(() => {
  const $ = (id) => document.getElementById(id);
  const sides = {
    green: ['brain','brain','brain','feet','feet','shotgun'],
    yellow: ['brain','brain','feet','feet','shotgun','shotgun'],
    red: ['brain','feet','feet','shotgun','shotgun','shotgun']
  };
  const colors = ['green','green','green','green','green','green','yellow','yellow','yellow','yellow','red','red','red'];
  const icons = { brain:'▣', feet:'»', shotgun:'✹' };
  const labels = { brain:'BRAIN', feet:'RUN', shotgun:'BLAST' };
  let state, audio, soundOn = true, toastTimer;

  function newGame() {
    state = { scores:[0,0], turn:0, round:1, cup:[], feet:[], brains:0, blasts:0, rolled:false, busy:false, ending:false, finale:false, rebuttalPlayer:null, suddenDeath:false, sdDone:new Set() };
    makeCup();
    $('result-modal').classList.add('hidden');
    $('round-label').textContent = 'NIGHT 01 · ROUND 1';
    beginTurn(0);
  }
  function makeCup() { state.cup = colors.map((color,id)=>({id,color})); }
  function beginTurn(player) {
    if (state.ending) return;
    state.turn = player; state.brains = 0; state.blasts = 0; state.feet = []; state.lastDice = []; state.rolled = false; state.busy = false;
    makeCup();
    render();
    if (player === 0) {
      setStatus(state.suddenDeath ? 'Sudden death. One more round between the living and the dead.' : state.finale ? 'Final rebuttal! You still have one last chance.' : 'Your hunger is showing. Draw three dice to begin.');
    } else {
      setStatus(state.finale ? 'Final rebuttal! Grim Jim is taking one last turn...' : 'Grim Jim is eyeing the cup...');
      scheduleAI(800);
    }
  }
  function setStatus(text) { $('status-text').textContent = text; }
  function playTone(freq=220, duration=.11, type='square', volume=.035) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type=type; osc.frequency.setValueAtTime(freq,audio.currentTime); osc.frequency.exponentialRampToValueAtTime(Math.max(50,freq*.68),audio.currentTime+duration);
      gain.gain.setValueAtTime(volume,audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);
      osc.connect(gain); gain.connect(audio.destination); osc.start(); osc.stop(audio.currentTime+duration);
    } catch(_) {}
  }
  function soundRoll() { [190,260,150].forEach((f,i)=>setTimeout(()=>playTone(f,.09,'triangle',.035),i*65)); }
  function showToast(message) { const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),1900); }
  function resultFor(die) { const options=sides[die.color]; return options[Math.floor(Math.random()*options.length)]; }

  function roll(isAI=false) {
    if (state.busy || state.ending || state.turn!== (isAI?1:0)) return;
    state.busy=true; state.rolled=true;
    const held=state.feet;
    const needed=Math.max(0,3-held.length);
    const pulled=state.cup.splice(0,Math.min(needed,state.cup.length));
    if (!pulled.length && !held.length) {
      makeCup();
      pulled.push(...state.cup.splice(0,Math.min(3,state.cup.length)));
    }
    // Footsteps remain in the hand, but are rolled again alongside newly drawn dice.
    const outcomes=[...held,...pulled].map(die=>({ ...die, outcome:resultFor(die) }));
    state.feet=[];
    const kept=outcomes.filter(d=>d.outcome==='feet');
    const brains=outcomes.filter(d=>d.outcome==='brain').length;
    const blasts=outcomes.filter(d=>d.outcome==='shotgun').length;
    state.feet.push(...kept);
    state.brains+=brains; state.blasts+=blasts;
    // Brains and shotgun dice return to the cup after every throw; footsteps remain on the mat.
    state.cup.push(...outcomes.filter(d=>d.outcome!=='feet').map(({id,color})=>({id,color})));
    state.lastDice=[...state.feet.map(d=>({...d,outcome:'feet',kept:true})),...outcomes.filter(d=>d.outcome!=='feet')];
    render();
    document.querySelectorAll('#dice-row .die').forEach((die,index)=>{
      die.style.setProperty('--roll-index',index);
      die.style.animationDelay=`${index*.08}s`;
    });
    $('rolling-mat').classList.add('rolling');
    $('dice-cup').classList.add('shake');
    soundRoll();
    setTimeout(()=>{
      $('rolling-mat').classList.remove('rolling'); $('dice-cup').classList.remove('shake');
      state.busy=false; render();
      if (state.blasts>=3) {
        playTone(100,.4,'sawtooth',.06); document.body.classList.add('shake-screen');setTimeout(()=>document.body.classList.remove('shake-screen'),450);
        setStatus(isAI?'Three blasts! Grim Jim loses his unbanked brains.':'Three blasts! Your unbanked brains are lost.');
        showToast(isAI?'GRIM JIM BUSTED!':'BUST! THE DEAD CLAIM YOUR BRAINS.');
        setTimeout(()=>endTurn(false),1200); return;
      }
      if (isAI) {
        const shouldStop=aiShouldStop();
        setStatus(shouldStop?`Grim Jim banks ${state.brains} brain${state.brains===1?'':'s'} and calls it a night.`:`Grim Jim is pushing his luck... ${state.brains} brain${state.brains===1?'':'s'} so far.`);
        scheduleAI(shouldStop?900:1050,shouldStop?'bank':'roll');
      } else {
        const summary=[];
        if(brains)summary.push(`+${brains} brain${brains===1?'':'s'}`);
        if(blasts)summary.push(`${state.blasts} blast${state.blasts===1?'':'s'} taken`);
        if(kept.length)summary.push(`${state.feet.length} footsteps held`);
        setStatus(summary.length?`The bones say: ${summary.join(' · ')}. Push on or bank?`:'No brains, no blasts. The graveyard is holding its breath.');
      }
    },760);
  }
  function aiShouldStop() {
    // Cautious when wounded, ambitious when the turn is still empty.
    if (state.blasts>=2) return true;
    if (state.brains>=4) return true;
    if (state.brains>=3 && state.blasts>=1) return true;
    if (state.brains>=2 && state.blasts>=1) return Math.random()<.78;
    if (state.brains>=2) return Math.random()<.57;
    if (state.brains===1 && state.blasts>=1) return Math.random()<.36;
    return Math.random()<.22;
  }
  function scheduleAI(delay,action='think') {
    if (state.turn!==1 || state.ending) return;
    setTimeout(()=>{
      if(state.turn!==1||state.ending||state.busy)return;
      if(action==='bank')endTurn(true); else if(action==='roll')roll(true); else roll(true);
    },delay);
  }
  function bank() {
    if(state.turn!==0||state.busy||!state.rolled||state.ending)return;
    endTurn(true);
  }
  function endTurn(bankBrains) {
    if(state.ending)return;
    const actor=state.turn;
    if(bankBrains) {
      state.scores[actor]+=state.brains;
      if(state.brains>0) { showToast(actor===0?`BANKED ${state.brains} BRAIN${state.brains===1?'':'S'}!`:`GRIM JIM BANKED ${state.brains}!`); playTone(420,.16,'square',.045); }
    }
    if(state.suddenDeath) {
      state.sdDone.add(actor);
      if(state.sdDone.size===2) {
        if(state.scores[0]!==state.scores[1]) { finish(state.scores[0]>state.scores[1]); return; }
        state.sdDone.clear(); state.round++; $('round-label').textContent=`NIGHT 01 · SUDDEN DEATH ${Math.floor((state.round)/2)+1}`;
        showToast('Still tied! Another sudden-death round.');
        beginTurn(0); return;
      }
      beginTurn(actor===0?1:0); return;
    }
    if(state.finale && actor===state.rebuttalPlayer) { resolveFinale(); return; }
    if(!state.finale && state.scores[actor]>=13) {
      state.finale=true;state.rebuttalPlayer=actor===0?1:0;
      showToast(`${actor===0?'YOU':'GRIM JIM'} HIT 13! FINAL REBUTTAL!`);
    }
    state.round++;
    $('round-label').textContent=`NIGHT 01 · ROUND ${state.round}`;
    beginTurn(actor===0?1:0);
  }
  function resolveFinale() {
    if(state.scores[0]===state.scores[1]) {
      state.suddenDeath=true; state.sdDone.clear(); state.round++;
      $('round-label').textContent='NIGHT 01 · SUDDEN DEATH';
      setStatus('A perfect tie. Sudden death begins — both zombies get one more turn.');
      showToast('TIED AT THE TOP — SUDDEN DEATH!');
      setTimeout(()=>beginTurn(0),1000);
    } else finish(state.scores[0]>state.scores[1]);
  }
  function finish(playerWon) {
    state.ending=true; render();
    $('result-title').textContent=playerWon?'YOU WIN!':'GRIM JIM WINS';
    $('result-copy').textContent=playerWon?`You banked ${state.scores[0]} brains to Grim Jim’s ${state.scores[1]}. The graveyard feast is yours.`:`Grim Jim banked ${state.scores[1]} brains to your ${state.scores[0]}. The old bones got the better of you this time.`;
    $('result-modal').classList.remove('hidden');
    playTone(playerWon?560:130,.45,playerWon?'square':'sawtooth',.055);
  }

  function renderDie(die,index) {
    const el=document.createElement('div');el.className=`die ${die.color}${die.kept?' kept':''}`;el.style.animationDelay=`${index*.07}s`;
    el.setAttribute('aria-label',`${die.color} die: ${die.outcome}${die.kept?', footsteps held':''}`);
    el.innerHTML=`<span class="die-icon">${icons[die.outcome]}</span><span class="die-outcome">${labels[die.outcome]}</span>`;
    return el;
  }
  function render() {
    $('player-banked').textContent=state.scores[0];$('ai-banked').textContent=state.scores[1];
    $('turn-brains').textContent=state.brains;$('turn-blasts').textContent=state.blasts;
    $('cup-count').textContent=state.cup.length;
    const row=$('dice-row');row.innerHTML='';
    (state.lastDice||[]).forEach((d,i)=>row.appendChild(renderDie(d,i)));
    $('mat-hint').classList.toggle('hidden',(state.lastDice||[]).length>0);
    $('blast-track').querySelectorAll('i').forEach((el,i)=>el.classList.toggle('hit',i<state.blasts));
    const isPlayer=state.turn===0;
    $('player-score-card').classList.toggle('active',isPlayer);$('ai-score-card').classList.toggle('rival-active',!isPlayer);
    $('player-turn-tag').textContent=isPlayer?'YOUR TURN':'WAITING';$('ai-turn-tag').textContent=isPlayer?'WAITING':'THINKING';
    $('roll-button').disabled=!isPlayer||state.busy||state.ending;
    $('bank-button').disabled=!isPlayer||state.busy||state.ending||!state.rolled;
    $('roll-button').querySelector('b').textContent=state.rolled?'ROLL AGAIN':'ROLL';
    $('roll-button').querySelector('small').textContent=state.rolled?'PUSH YOUR LUCK':'LET THE BONES FALL';
    $('bank-button').querySelector('b').textContent=state.brains?`BANK ${state.brains} BRAIN${state.brains===1?'':'S'}`:'STOP & BANK';
    $('turn-note').textContent=state.finale?'Final rebuttal is live — highest banked score takes the graveyard.':state.suddenDeath?'Sudden death: each player gets one turn; ties keep rolling.':'A turn ends at 3 shotgun blasts. Keep your footsteps to roll them again.';
  }

  $('roll-button').addEventListener('click',()=>roll(false));
  $('bank-button').addEventListener('click',bank);
  $('new-game').addEventListener('click',newGame);
  $('play-again').addEventListener('click',newGame);
  $('sound-toggle').addEventListener('click',()=>{soundOn=!soundOn;$('sound-toggle').innerHTML=`♫ <span>SOUND ${soundOn?'ON':'OFF'}</span>`;if(soundOn)playTone(360,.12);});
  newGame();
})();
