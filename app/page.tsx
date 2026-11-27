import { Workspace } from "@/components/home/Workspace";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Tweaks } from "@/components/layout/Tweaks";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <Workspace />
      <footer className="foot pg-foot">
        <span>YouDownloader · usage personnel</span>
        <span>Respectez les droits des auteurs des contenus que vous enregistrez.</span>
      </footer>
      <Tweaks />
    </>
  );
}
