import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, photoRequest } from '../services/api.js';

function PhotoPreview({ slot }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl;
    photoRequest(slot, 'GET', undefined, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [slot]);
  if (error) return <p role="alert">{error}</p>;
  return url ? <img className="progress-photo" src={url} alt={slot + ' progress photo'} /> : <p role="status">Loading photo…</p>;
}

function PhotoSlot({ slot, photo, refresh }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save(method, file) {
    if (file && (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 4 * 1024 * 1024)) {
      setMessage('Choose a JPEG or PNG file up to 4 MB.');
      return;
    }
    setMessage(''); setBusy(true);
    try {
      await photoRequest(slot, method, file);
      await refresh({ throwOnError: true });
      setMessage(method === 'DELETE' ? 'Photo removed.' : 'Photo saved.');
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }
  return <div><h3>{slot === 'before' ? 'Before' : 'After'}</h3>
    {photo && <PhotoPreview slot={slot} key={photo.updatedAt}/>}
    <label>{photo ? 'Replace' : 'Add'} {slot} photo
      <input type="file" accept="image/jpeg,image/png" disabled={busy} onChange={event => {
        const file = event.target.files[0];
        event.target.value = '';
        if (file) save('PUT', file);
      }}/>
    </label>
    {photo && <button type="button" disabled={busy} onClick={() => save('DELETE')}>Remove {slot} photo</button>}
    <p role="status">{busy ? 'Saving…' : message}</p>
  </div>;
}

export default function ProgressPhotos({ userId }) {
  const photos = useQuery({ queryKey: ['photos', userId], queryFn: ({ signal }) => api('photos', undefined, signal), retry: false });
  return <section className="sheet"><h2>Private progress photos</h2>
    <p>Only you can view these photos. Choose a JPEG or PNG up to 4 MB and 12 megapixels.</p>
    {photos.isError ? <p role="alert">{photos.error.message} <button onClick={() => photos.refetch()}>Retry</button></p>
      : photos.isPending ? <p role="status">Loading photos…</p>
      : <div className="photo-pair">{['before','after'].map(slot =>
        <PhotoSlot key={slot} slot={slot} photo={photos.data.find(item => item.slot === slot)} refresh={photos.refetch}/>)}</div>}
  </section>;
}
