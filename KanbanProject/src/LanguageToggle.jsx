export default function LanguageToggle({ language, onChange }) {
  const nextLanguage = language === 'en' ? 'fr' : 'en'

  return (
    <button
      aria-label={language === 'en' ? 'Switch language to French' : 'Passer en anglais'}
      className="language-toggle"
      onClick={onChange}
      type="button"
      title={language === 'en' ? 'Français' : 'English'}
    >
      {nextLanguage.toUpperCase()}
    </button>
  )
}
