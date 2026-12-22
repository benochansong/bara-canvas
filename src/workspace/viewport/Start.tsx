import {
  FolderOpen,
  ArchiveRestore,
  Plus,
  ImageUp,
  SlidersHorizontal,
  Monitor,
  Smartphone,
  File,
  Square,
  Box,
  Boxes,
  TvMinimal,
} from 'lucide-react'
import { Recents } from '../dialogs/Library'
import { Wordmark } from '../../assets/brand/Wordmark'
import { SLOGAN, SUBTITLE } from '../../app/identity'
import { presets, type PresetKey } from '../../core/document/presets'
import { useText } from '../../i18n'

const icons = {
  fullHD: Monitor,
  qhd: Monitor,
  uhd: TvMinimal,
  square: Square,
  portrait: Smartphone,
  a4: File,
  a3: File,
  texture: Box,
  textureHD: Boxes,
  texture4K: Boxes,
}
export function Start({
  create,
  recover,
  open,
  browse,
}: {
  browse: (fileName?: string) => void
  recover: () => void
  create: (key?: PresetKey) => void
  open: () => void
}) {
  const t = useText()
  return (
    <div className="start">
      <section className="start-content">
        <header className="welcome">
          <div className="subtitle">{SUBTITLE}</div>
          <h1>
            <Wordmark />
          </h1>
          <p>{SLOGAN}</p>
          <div className="actions">
            <button className="primary" onClick={() => create()}>
              <Plus />
              {t.newDoc}
            </button>
            <button className="secondary" onClick={open}>
              <FolderOpen />
              {t.open}
            </button>
          </div>
        </header>
        <h2>{t.presets}</h2>
        <div className="presets">
          {presets.map(({ key, width, height }) => {
            const Icon = icons[key]
            return (
              <button key={key} onClick={() => create(key)}>
                <Icon />
                <span>
                  {t[key]}
                  <small>
                    {width} × {height} px
                  </small>
                </span>
              </button>
            )
          })}
          <button onClick={() => create('custom')}>
            <SlidersHorizontal />
            <span>
              {t.custom}
              <small>{t.setDimensions}</small>
            </span>
          </button>
          <button onClick={recover}>
            <ArchiveRestore />
            <span>
              {t.recoveryCenter}
              <small>{t.artLocal}</small>
            </span>
          </button>
        </div>
        <button className="drop" onClick={open}>
          <ImageUp />
          {t.drop}
          <span>.bcanvas · PNG · JPEG · WebP</span>
        </button>
        <Recents browse={browse} inline dismiss={() => {}} />
      </section>
    </div>
  )
}
