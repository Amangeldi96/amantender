// Telegram adds tgWebApp… parameters to the address only when the site is opened as a Mini App.
export function telegram(){
  if(!location.hash.includes('tgWebApp'))return
  const script=document.createElement('script')
  script.src='https://telegram.org/js/telegram-web-app.js'
  script.onload=()=>{
    const app=window.Telegram?.WebApp
    if(!app)return
    app.ready()
    app.expand()
    if(app.isVersionAtLeast('6.1')){app.setHeaderColor('#07080a');app.setBackgroundColor('#07080a')}
    // Scrolling the list down must not close the app.
    if(app.isVersionAtLeast('7.7'))app.disableVerticalSwipes()
    document.addEventListener('click',e=>{
      const link=e.target.closest?.('a[target="_blank"]')
      if(!link||e.defaultPrevented||!/^https?:/.test(link.href))return
      e.preventDefault()
      if(link.hostname==='t.me')app.openTelegramLink(link.href)
      else app.openLink(link.href)
    })
  }
  document.head.append(script)
}
