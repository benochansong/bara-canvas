import { Globe, ChevronDown } from 'lucide-react'
import { useLocale, setLanguage, useText } from '../i18n'

export function Language() {
  const { language } = useLocale()
  const t = useText()
  return (
    <label className="language">
      <Globe />
      {language === 'en' ? 'English' : '한국어'}
      <ChevronDown />
      <select
        aria-label={t.language}
        value={language}
        onChange={(e) => setLanguage(e.target.value === 'ko' ? 'ko' : 'en')}
      >
        <option value="en">English</option>
        <option value="ko">한국어</option>
      </select>
    </label>
  )
}
