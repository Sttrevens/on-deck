export function startLoop(session,audio,view,clock) {
  let frame=0,disposed=false;
  const flush=()=>audio.apply(session.drainEffects());
  function pause(){session.pause();flush();view.render(session.snapshot());}
  function visibility(){if(document.hidden)pause();}
  function animate(){
    if(disposed)return;
    session.update();flush();view.render(session.snapshot());frame=requestAnimationFrame(animate);
  }
  document.addEventListener('visibilitychange',visibility);frame=requestAnimationFrame(animate);
  return {pause,flush,dispose(){disposed=true;cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',visibility);}};
}
