import { useState } from 'react'

export function useLanguage() {
  const [language, setLanguage] = useState(() => (
    window.localStorage.getItem('taskio-language') === 'fr' ? 'fr' : 'en'
  ))

  const changeLanguage = () => {
    const nextLanguage = language === 'en' ? 'fr' : 'en'
    window.localStorage.setItem('taskio-language', nextLanguage)
    setLanguage(nextLanguage)
  }

  return [language, changeLanguage]
}
