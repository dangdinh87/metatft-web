import { tx } from '../../lib/i18n/tx';
import { CheckIcon } from '../common/ui-icons';
import { RangeRow, Section, ToggleRow } from './SettingsControls';
import { MUSIC_TRACK_IDS, type MusicTrackId } from './academy-music';
import type { AcademySettings } from './academy-storage';

const trackInfo = (id: MusicTrackId) => ({
  chill: { name: tx('Chill', 'Chill'), note: tx('Soft pads, slow and open', 'Pad êm, nhịp chậm, thoáng') },
  lofi: { name: tx('Lo-fi', 'Lo-fi'), note: tx('Dusty drums, lazy swing', 'Trống mộc, nhịp lười') },
  synth: { name: tx('Synth', 'Synth'), note: tx('Pulsing bass and arpeggios', 'Bass dồn và arpeggio') },
}[id]);

export function SettingsSound({ value, onChange, onPreview }: {
  value: AcademySettings;
  onChange: (next: AcademySettings) => void;
  onPreview: () => void;
}) {
  const set = (patch: Partial<AcademySettings>) => onChange({ ...value, ...patch });
  const off = !value.sound;
  return <Section title={tx('Sound', 'Âm thanh')}>
    <div className="ras-rows">
      <ToggleRow hook="sound" title={tx('Enable sound', 'Bật âm thanh')}
        help={tx('Effects and music.', 'Tiếng hiệu ứng và nhạc nền.')}
        checked={value.sound} onChange={sound => set({ sound })} />
      <RangeRow hook="master" title={tx('Master volume', 'Âm lượng tổng')} value={value.masterVolume} disabled={off}
        onChange={masterVolume => set({ masterVolume })} onCommit={onPreview} />
      <RangeRow hook="sfx" title={tx('Effects', 'Hiệu ứng')} value={value.sfxVolume} disabled={off}
        onChange={sfxVolume => set({ sfxVolume })} onCommit={onPreview} />
      <RangeRow hook="music" title={tx('Music', 'Nhạc nền')} value={value.musicVolume} disabled={off || !value.music}
        onChange={musicVolume => set({ musicVolume })} />
    </div>
    <h4>{tx('Track', 'Bản nhạc')}</h4>
    <div className="ras-rows">
      <ToggleRow hook="music-on" title={tx('Play music', 'Phát nhạc nền')}
        help={tx('Plays in a round, softer in the last 10 seconds.', 'Chạy khi đang luyện, nhỏ lại ở 10 giây cuối.')}
        checked={value.music} disabled={off} onChange={music => set({ music })} />
      <div className="ras-tracks" role="radiogroup" aria-label={tx('Track', 'Bản nhạc')}>
        {MUSIC_TRACK_IDS.map(id => {
          const info = trackInfo(id);
          const selected = value.musicTrack === id;
          return <button type="button" key={id} role="radio" aria-checked={selected} className="ras-track" data-music-track={id}
            disabled={off || !value.music} onClick={() => set({ musicTrack: id })}>
            <span className="ras-card-name"><span>{info.name}</span>{selected && <CheckIcon className="size-3.5" />}</span>
            <small>{info.note}</small>
          </button>;
        })}
      </div>
    </div>
    <p className="ras-foot">{tx('Original music, generated in your browser.', 'Nhạc do site tự tạo ngay trong trình duyệt.')}</p>
  </Section>;
}
