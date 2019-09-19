(function () {
  if (!/loaded|interactive|complete/.test(document.readyState)) document.addEventListener("DOMContentLoaded", onLoad)
  else onLoad()

  function onLoad() {
    const preloader = document.querySelector('.preloader')

    preloader.className += ' preloader--closing'

    setTimeout(
      () => { preloader.className += ' preloader--closed' },
      500
    )
  }
})()