import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import API, { errorText, shrinkPhoto, uploadPhoto } from '../services/api';
import { catalog } from '../helpers';
import Icon from '../components/Icon';
import { EMPTY_STOCK, StockEditor, fromVariants, toVariants } from '../components/Stock';
import { SpecFields } from '../components/Specs';
import LocationSelect from '../components/LocationSelect';
import { ErrorNote, Field, Loading } from '../components/Common';

const BLANK = { title: '', description: '', category: '', subcategory: '', condition: '', priceType: 'fixed', price: '', location: '', area: '', proofType: '', employer: '', payPeriod: 'month', workMode: '', address: '', stock: EMPTY_STOCK, specs: {} };
const MAX = 8;

const PostAd = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(id ? null : BLANK);
  const [photos, setPhotos] = useState([]);
  const [docs, setDocs] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    API.get(`/listings/${id}`).then(({ data: { listing: l } }) => {
      setForm({ title: l.title, description: l.description || '', category: l.category, subcategory: l.subcategory || '', condition: l.item_condition || '',
        priceType: l.price_type, price: Number(l.price) || '', location: catalog.coords[l.location] ? l.location : '', area: l.area || '', proofType: l.proof_type || '',
        employer: l.employer || '', payPeriod: l.pay_period || 'month', workMode: l.work_mode || '', address: l.address || '', stock: fromVariants(l.variants), specs: l.specs || {} });
      setPhotos(l.files);
    }).catch((e) => setError(errorText(e)));
  }, [id]);

  if (!form) return error ? <div className="wrap"><p className="error">{error}</p></div> : <Loading />;
  const set = (changes) => setForm({ ...form, ...changes });
  const category = catalog.categories.find((c) => c.key === form.category);
  const property = form.category === 'property';
  const job = form.category === 'jobs';
  const listing = job || form.category === 'services'; // nothing is being sold
  const fashion = form.category === 'fashion';
  const stocked = ['fashion', 'electronics', 'furniture'].includes(form.category);
  const isPdf = (f) => f.mime === 'application/pdf';
  const noCondition = ['property', 'jobs', 'services'].includes(form.category);
  const needsPrice = ['fixed', 'negotiable'].includes(form.priceType);

  const addPhotos = async (e) => {
    const files = [...e.target.files].slice(0, MAX - photos.length);
    e.target.value = '';
    setError('');
    for (const [i, file] of files.entries()) {
      setBusy(`Adding file ${i + 1} of ${files.length}…`);
      try { const p = await uploadPhoto(file); setPhotos((old) => [...old, p]); } catch (err) {
        if (err.response?.status === 413) setError('That file is over 5 MB. Please use a smaller one.');
        else setError(err.response || err.request ? errorText(err) : 'We could not open that photo. Please try a JPG or PNG.');
      }
    }
    setBusy('');
  };
  const addDocs = async (e) => {
    const files = [...e.target.files].slice(0, 5 - docs.length);
    e.target.value = '';
    setError('');
    for (const file of files) {
      setBusy('Adding your document…');
      try {
        const body = file.type === 'application/pdf' ? file : await shrinkPhoto(file);
        const { data } = await API.post('/documents', body, { params: { name: file.name }, headers: { 'Content-Type': body.type } });
        setDocs((old) => [...old, data]);
      } catch (err) { setError(err.response?.status === 413 ? 'That document is over 5 MB. Please use a smaller one.' : errorText(err)); }
    }
    setBusy('');
  };
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (property && !id && !docs.length) return setError('Please add a photo or PDF of your proof for this property');
    setBusy('Saving your ad…');
    try {
      const { stock, ...rest } = form;
      const body = { ...rest, variants: stocked ? toVariants(stock) : undefined, imageIds: photos.map((p) => p.id), documentIds: docs.map((d) => d.id) };
      const { data } = id ? await API.put(`/listings/${id}`, body) : await API.post('/listings', body);
      return navigate(data.status === 'pending' ? '/my-ads?posted=pending' : `/my-ads?posted=${data.listingId}`);
    } catch (err) { setBusy(''); return setError(errorText(err)); }
  };

  return (
    <div className="wrap narrow">
      <h1>{id ? 'Edit your ad' : 'Post an ad'}</h1>
      <form className="panel form" onSubmit={submit}>
        <Field label="Category">
          <select required value={form.category} disabled={!!id && property} onChange={(e) => { if (e.target.value !== 'jobs') setPhotos(photos.filter((f) => !isPdf(f))); set({ category: e.target.value, subcategory: '', condition: '', price: '', priceType: 'fixed', stock: EMPTY_STOCK, specs: {} }); }}>
            <option value="" disabled>Choose a category</option>{catalog.categories.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
        </Field>
        {category && <Field label={job ? 'Contract type' : 'Type'}>
          <select required value={form.subcategory} onChange={(e) => set({ subcategory: e.target.value, stock: { ...form.stock, sizes: [], qty: {} }, specs: {} })}><option value="" disabled>Choose a type</option>{category.subs.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>}
        <Field label={job ? 'Role' : 'Title'}><input required minLength="3" maxLength="100" value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder={{ property: 'e.g. 3 bedroom house in Woodlands', jobs: 'e.g. Accounts Assistant', services: 'e.g. House painting and repairs' }[form.category] || 'e.g. Toyota Corolla 2012, automatic'} /></Field>
        {job && <Field label="Employer name"><input required maxLength="100" value={form.employer} onChange={(e) => set({ employer: e.target.value })} /></Field>}

        <fieldset><legend>{job ? 'File/Photos' : 'Photos'}</legend><small>{job ? `PDF, JPEG or PNG. Up to ${MAX}.` : `Up to ${MAX}. The first one is shown in searches.`}</small>
          <div className="photo-grid">
            {photos.map((p, i) => (
              <div key={p.id}>{isPdf(p) ? <span className="pdf"><Icon name="file" size={30} />{p.filename}</span> : <img src={p.url} alt={`${i + 1}`} />}
                {isPdf(p) || (job && photos.filter((x) => !isPdf(x)).length < 2) ? null : p === photos.find((x) => !isPdf(x)) ? <span className="tag dark">Main photo</span> : <button type="button" className="make-main" onClick={() => setPhotos([p, ...photos.filter((x) => x !== p)])}>Make main</button>}
                <button type="button" className="icon-btn remove" onClick={() => setPhotos(photos.filter((x) => x !== p))} aria-label={`Remove file ${i + 1}`}><Icon name="close" size={16} /></button></div>
            ))}
            {photos.length < MAX && <label className="add"><Icon name={job ? 'file' : 'camera'} size={28} />{job ? 'Add files' : 'Add photos'}<input type="file" accept={job ? 'image/jpeg,image/png,application/pdf' : 'image/*'} multiple onChange={addPhotos} disabled={!!busy} /></label>}
          </div>
        </fieldset>

        <Field label="Description" hint={listing ? null : property ? 'Bedrooms, water, power, security, and what the rent includes.' : 'Age, condition, any faults, and why you are selling.'}>
          <textarea required minLength="10" maxLength="5000" rows="6" value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        {!noCondition && <Field label="Condition"><select value={form.condition} onChange={(e) => set({ condition: e.target.value })}><option value="">Not sure</option><option value="new">Brand new</option><option value="used">Used</option></select></Field>}
        <SpecFields subcategory={form.subcategory} specs={form.specs} onChange={(specs) => set({ specs })} />
        {stocked && form.subcategory && <StockEditor category={form.category} subcategory={form.subcategory} needColour={fashion && form.subcategory !== 'Hair & Beauty'} stock={form.stock} onChange={(stock) => set({ stock })} />}
        {job ? <div className="two">
          <Field label="Pay/Salary in kwacha (optional)"><input type="number" min="1" max="99999999" step="0.01" inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value })} /></Field>
          <Field label="Paid per"><select value={form.payPeriod} onChange={(e) => set({ payPeriod: e.target.value })}>{catalog.payPeriods.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></Field>
        </div> : <div className="two">
          <Field label="Price type"><select value={form.priceType} onChange={(e) => set({ priceType: e.target.value })}>
            <option value="fixed">Fixed price</option><option value="negotiable">Open to offers</option><option value="free">Free</option><option value="contact">Contact for price</option></select></Field>
          {needsPrice && <Field label={stocked ? 'Price for one, in kwacha' : 'Price in kwacha'}><input type="number" required min="1" max="99999999" step="0.01" inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value })} /></Field>}
        </div>}
        <div className="two">
          <Field label="Town"><LocationSelect value={form.location} onChange={(v) => set({ location: v })} label="Town" empty="Choose a town" required /></Field>
          <Field label="Area (optional)"><input maxLength="100" value={form.area} onChange={(e) => set({ area: e.target.value })} placeholder="e.g. Kabulonga" /></Field>
        </div>
        {job && <>
          <Field label="Address"><input maxLength="200" value={form.address} onChange={(e) => set({ address: e.target.value })} /></Field>
          <Field label="Location"><select required value={form.workMode} onChange={(e) => set({ workMode: e.target.value })}><option value="" disabled>Choose one</option>{catalog.workModes.map((m) => <option key={m}>{m}</option>)}</select></Field>
        </>}

        {property && (
          <fieldset className="proof"><legend>Proof for this property</legend>
            <p>Every property ad is checked by our team before it goes live. Only our team can open your document. Buyers never see it.</p>
            <Field label="What do you have?"><select required value={form.proofType} onChange={(e) => set({ proofType: e.target.value })}><option value="" disabled>Choose one</option>{catalog.proofTypes.map((t) => <option key={t}>{t}</option>)}</select></Field>
            {docs.map((d) => <p key={d.id} className="doc"><Icon name="file" size={20} />{d.filename}<button type="button" className="link" onClick={() => setDocs(docs.filter((x) => x !== d))}>Remove</button></p>)}
            <label className="btn plain"><Icon name="file" size={20} />{id ? 'Add another document' : 'Add a photo or PDF'}<input className="hidden-file" type="file" accept="image/*,application/pdf" multiple onChange={addDocs} disabled={!!busy} /></label>
          </fieldset>
        )}
        <ErrorNote>{error}</ErrorNote>
        <button className="btn blue full" disabled={!!busy}>{busy || (id ? 'Save changes' : property ? 'Send for approval' : 'Post ad')}</button>
      </form>
    </div>
  );
};
export default PostAd;
