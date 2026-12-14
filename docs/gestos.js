// La página se desplaza con un dedo. Los ajustes de lectura son independientes.
export function configurarGestos(destino) {
  const opciones = { capture: true, passive: false };
  function cancelar(evento) {
    if (evento.cancelable) evento.preventDefault();
  }
  function variosDedos(evento) {
    if (evento.touches.length > 1) cancelar(evento);
  }

  function protegerTexto(evento) {
    const origen = evento.target;
    const campo = origen.nodeType === 3 ? origen.parentElement : origen;
    if (
      campo?.tagName === 'INPUT' ||
      campo?.tagName === 'TEXTAREA' ||
      campo?.isContentEditable
    )
      return;
    cancelar(evento);
  }

  destino.addEventListener('selectstart', protegerTexto, opciones);
  // Safari emite sus propios eventos de gesto, también en las apps instaladas.
  destino.addEventListener('gesturestart', cancelar, opciones);
  destino.addEventListener('gesturechange', cancelar, opciones);
  destino.addEventListener('touchstart', variosDedos, opciones);
  destino.addEventListener('touchmove', variosDedos, opciones);
}
