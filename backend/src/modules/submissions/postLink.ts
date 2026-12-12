import type { Platform } from "../../core/db/enums.js";
import { badRequest } from "../../core/errors/httpErrors.js";

export function parsePostLink(value: string, platform: Platform) {
  const url = new URL(value);
  if (url.protocol === "https:" && !url.username && !url.password && !url.port) {
    const { hostname, pathname } = url;
    if (platform === "TIKTOK") {
      if (["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(hostname)) {
        const video = /^\/@([A-Za-z0-9._]+)\/video\/(\d{1,30})\/?$/.exec(pathname);
        if (video) return { url: `https://www.tiktok.com/@${video[1]}/video/${video[2]}`, externalId: video[2]! };
      }
      if (["vm.tiktok.com", "vt.tiktok.com"].includes(hostname) && /^\/[A-Za-z0-9]+\/?$/.test(pathname)) {
        return { url: `https://${hostname}${pathname.replace(/\/$/, "")}/`, externalId: null };
      }
    }
    if (platform === "INSTAGRAM" && ["instagram.com", "www.instagram.com"].includes(hostname)) {
      const match = /^\/(reel|p)\/([A-Za-z0-9_-]+)\/?$/.exec(pathname);
      if (match) return { url: `https://www.instagram.com/${match[1]}/${match[2]}/`, externalId: match[2]! };
    }
    if (platform === "YOUTUBE") {
      let id: string | null | undefined;
      if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(hostname)) {
        id = pathname === "/watch" ? url.searchParams.get("v") : /^\/shorts\/([A-Za-z0-9_-]+)\/?$/.exec(pathname)?.[1];
      }
      if (hostname === "youtu.be") id = /^\/([A-Za-z0-9_-]+)\/?$/.exec(pathname)?.[1];
      if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
        return { url: `https://www.youtube.com/watch?v=${id}`, externalId: id };
      }
    }
  }
  throw badRequest("Linkul nu indică o postare de pe platforma clipului.");
}
