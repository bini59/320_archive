import { BoxIcon } from "@/app/icons";
import type { Folder } from "@/lib/archive/types";
import Link from "next/link";
import { LibraryFolderForm } from "./library-folder-form";

export function LibraryView({ children }: { children: React.ReactNode }) {
  return <div className="page library-page"><div className="page-head"><div><h1>내 보관함</h1><p>보관한 사이트를 폴더별로 관리하세요.</p></div></div>{children}</div>;
}

export function LibraryDataView({ folders, returnTo }: { folders: Folder[]; returnTo?: string }) {
  return <><div className="card"><div className="card-head">새 폴더</div><div className="card-body"><LibraryFolderForm returnTo={returnTo} /></div></div><section aria-labelledby="folder-heading" className="folder-section"><div className="section-heading"><h2 id="folder-heading">폴더</h2><span className="muted nums">{folders.length}개</span></div>{folders.length ? <div className="folder-grid library-folder-grid">{folders.map((folder) => <Link className="folder-card library-folder-card" href={`/library/${folder.id}`} key={folder.id}><span className="folder-icon"><BoxIcon size={20} /></span><span className="folder-name">{folder.name}</span><span className="folder-arrow" aria-hidden="true">→</span></Link>)}</div> : <div className="card empty library-empty-state"><span className="empty-mark"><BoxIcon size={17} /></span><strong>아직 폴더가 없습니다</strong><p>새 폴더를 만들어 보관한 사이트를 정리하세요.</p></div>}</section></>;
}
