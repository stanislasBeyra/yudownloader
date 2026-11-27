import { Film } from "@/components/ui/icons";
import type { MediaInfo } from "@/lib/downloader/types";
import { formatDuration, platformName } from "@/lib/format";

export function MediaCard({ info }: { info: MediaInfo }) {
  const duration = formatDuration(info.durationSeconds);

  return (
    <article className="pg-media glass rise" aria-label="Aperçu de la vidéo">
      <div className={`pg-thumb${info.thumbnail ? "" : " pg-thumb-empty"}`}>
        {info.thumbnail ? (
          // Miniature servie par la plateforme elle-même : next/image exigerait de déclarer
          // chaque domaine de CDN (ytimg, tiktokcdn, fbcdn…), qui changent souvent.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={info.thumbnail} alt="" referrerPolicy="no-referrer" loading="eager" decoding="async" />
        ) : (
          <Film size={36} />
        )}
        {duration && <span className="pg-dur">{duration}</span>}
      </div>

      <div className="pg-meta">
        <div className="pg-tags">
          <span className="tag">{platformName(info.platform)}</span>
          {duration && <span className="tag">{duration}</span>}
        </div>
        <h2 className="pg-title">{info.title}</h2>
        {info.uploader && <p className="pg-sub">{info.uploader}</p>}
      </div>
    </article>
  );
}
