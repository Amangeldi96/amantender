// Address of the always-on server (Railway). Set VITE_CLOUD_URL in Vercel; without it the old local links stay.
const value=String(import.meta.env.VITE_CLOUD_URL||'').trim().replace(/\/+$/,'')
export const cloudUrl=/^https:\/\/[a-z0-9.-]+$/i.test(value)?value:''
export const panel=hash=>(cloudUrl||'http://localhost:4186')+'/#'+hash
