'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import api, { extractResults, getApiErrorMessage } from '../../../../lib/api';
import { resolveMediaUrl } from '../../../../lib/media';

interface MenuItem {
  id: number;
  name?: string;
  description?: string;
  price?: string;
  is_available?: boolean;
  category?: string;
  image_url?: string;
}

interface Restaurant {
  id: number;
  name: string;
}

function normalizeMenuItems(payload: unknown): MenuItem[] {
  return extractResults<MenuItem>(payload).map((item) => ({
    ...item,
    name: item.name || '',
    description: item.description || '',
    price: item.price || '',
    category: item.category || '',
    image_url: item.image_url || '',
    is_available: item.is_available !== false,
  }));
}

export default function VendorMenuPage() {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [error, setError] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    category: '',
    is_available: true,
  });

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const restaurantsResponse = await api.get('/restaurants/manage/');
        if (!alive) return;
        const restaurants = extractResults<Restaurant>(restaurantsResponse.data);
        if (restaurants.length > 0) {
          const ownedRestaurant = restaurants[0];
          setRestaurant(ownedRestaurant);
          const menuResponse = await api.get(
            `/restaurants/manage/${ownedRestaurant.id}/menu-items/`
          );
          if (alive) setMenuItems(normalizeMenuItems(menuResponse.data));
        }
      } catch (requestError) {
        if (alive) setError(getApiErrorMessage(requestError, 'Failed to load menu workspace'));
      } finally {
        if (alive) setLoading(false);
      }
    }, 0);
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const handleSave = async () => {
    if (!restaurant) return;
    setError('');
    try {
      const payload = new FormData();
      payload.append('name', formData.name);
      payload.append('description', formData.description);
      payload.append('price', String(parseFloat(formData.price) || 0));
      payload.append('is_available', String(Boolean(formData.is_available)));
      if (imageFile) payload.append('image', imageFile);

      if (editingItem) {
        await api.patch(
          `/restaurants/manage/${restaurant.id}/menu-items/${editingItem.id}/`,
          payload,
          { headers: { 'Content-Type': 'multipart/form-data' } }
        );
      } else {
        await api.post(
          `/restaurants/manage/${restaurant.id}/menu-items/`,
          payload,
          { headers: { 'Content-Type': 'multipart/form-data' } }
        );
      }

      const menuResponse = await api.get(`/restaurants/manage/${restaurant.id}/menu-items/`);
      setMenuItems(normalizeMenuItems(menuResponse.data));

      setEditingItem(null);
      setShowAddForm(false);
      setImageFile(null);
      setImagePreview('');
      setFormData({
        name: '',
        description: '',
        price: '',
        category: '',
        is_available: true,
      });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to save menu item'));
    }
  };

  const handleDelete = async (id: number) => {
    if (!restaurant) return;
    if (!confirm('Delete this menu item?')) return;
    try {
      await api.delete(`/restaurants/manage/${restaurant.id}/menu-items/${id}/`);
      setMenuItems((current) => current.filter((item) => item.id !== id));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to delete menu item'));
    }
  };

  const uniqueCategories = Array.from(new Set(menuItems.map(item => item.category).filter(Boolean)));
  const categories = ['All', ...uniqueCategories];
  const [activeCategory, setActiveCategory] = useState('All');

  const filteredItems = activeCategory === 'All' 
    ? menuItems 
    : menuItems.filter(item => item.category === activeCategory);

  if (loading) return <div className="p-xl">Loading menu workspace...</div>;
  if (!restaurant) return (
    <div className="bg-[#FFFFFF] p-lg rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)]">
      <h2 className="font-headline-sm text-headline-sm text-on-background mb-sm">No restaurant found.</h2>
      <p className="font-body-md text-body-md text-on-surface-variant">Complete onboarding first.</p>
    </div>
  );

  return (
    <>
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-md mb-xxxl">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface">Menu Management</h2>
          <p className="font-body-md text-body-md text-on-surface-variant mt-xs">Curate your culinary offerings.</p>
        </div>
        <button 
          className="bg-[#FF6B35] text-[#ffffff] font-body-md text-body-md px-lg py-md rounded-lg flex items-center gap-sm hover:scale-[1.02] transition-transform shadow-[0_4px_20px_rgba(0,0,0,0.08)]"
          onClick={() => {
            setEditingItem(null);
            setFormData({ name: '', description: '', price: '', category: '', is_available: true });
            setImageFile(null);
            setImagePreview('');
            setShowAddForm(true);
          }}
        >
          <span className="material-symbols-outlined">add</span>
          <span>Add New Item</span>
        </button>
      </header>

      {error ? (
        <section className="bg-error-container text-on-error-container p-md rounded-[16px] mb-xl border border-error" role="alert">
          {error}
        </section>
      ) : null}

      {showAddForm ? (
        <section className="bg-surface-container-lowest rounded-[24px] p-xl shadow-[0_4px_20px_rgba(0,0,0,0.08)] mb-xxl border border-outline-variant">
          <h3 className="font-headline-sm text-headline-sm text-on-surface mb-lg">
            {editingItem ? 'Edit Menu Item' : 'Add New Menu Item'}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-lg mb-lg">
            <div className="flex flex-col gap-xs">
              <label className="font-body-sm text-body-sm text-on-surface-variant font-bold">Item Name</label>
              <input 
                className="bg-surface-bright border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                value={formData.name} 
                onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
                placeholder="e.g. Truffle Wagyu Burger"
              />
            </div>
            <div className="flex flex-col gap-xs">
              <label className="font-body-sm text-body-sm text-on-surface-variant font-bold">Price (Rs.)</label>
              <input 
                className="bg-surface-bright border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                value={formData.price} 
                type="number"
                step="0.01"
                onChange={(e) => setFormData({ ...formData, price: e.target.value })} 
                placeholder="0.00"
              />
            </div>
            <div className="flex flex-col gap-xs">
              <label className="font-body-sm text-body-sm text-on-surface-variant font-bold">Category</label>
              <input 
                className="bg-surface-bright border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:ring-2 focus:ring-primary focus:border-primary outline-none"
                value={formData.category} 
                onChange={(e) => setFormData({ ...formData, category: e.target.value })} 
                placeholder="e.g. Mains, Starters"
              />
            </div>
            <div className="flex items-center gap-sm mt-md md:mt-0">
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  className="sr-only peer" 
                  checked={formData.is_available} 
                  onChange={(e) => setFormData({ ...formData, is_available: e.target.checked })} 
                />
                <div className="w-11 h-6 bg-surface-variant peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
              <span className="font-body-md text-body-md text-on-surface font-bold">Currently Available</span>
            </div>
            <div className="md:col-span-2 flex flex-col gap-xs">
              <label className="font-body-sm text-body-sm text-on-surface-variant font-bold">Item Image</label>
              <label className="flex flex-col md:flex-row items-start md:items-center gap-md bg-surface-bright border border-dashed border-outline-variant rounded-[16px] p-md cursor-pointer hover:border-primary transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0] || null;
                    setImageFile(file);
                    setImagePreview(file ? URL.createObjectURL(file) : editingItem?.image_url || '');
                  }}
                />
                <div className="relative w-32 h-24 rounded-lg overflow-hidden bg-surface-container flex items-center justify-center text-on-surface-variant">
                  {imagePreview || editingItem?.image_url ? (
                    <Image src={imagePreview || resolveMediaUrl(editingItem?.image_url) || ''} alt="Menu item preview" fill className="object-cover" sizes="128px" unoptimized={Boolean(imagePreview)} />
                  ) : (
                    <span className="material-symbols-outlined text-[32px]">add_photo_alternate</span>
                  )}
                </div>
                <span className="font-body-md text-on-surface">
                  {imageFile ? imageFile.name : 'Upload a compressed Cloudinary menu image'}
                </span>
              </label>
            </div>
            <div className="md:col-span-2 flex flex-col gap-xs">
              <label className="font-body-sm text-body-sm text-on-surface-variant font-bold">Description</label>
              <textarea 
                className="bg-surface-bright border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:ring-2 focus:ring-primary focus:border-primary outline-none min-h-[100px] resize-y"
                rows={3} 
                value={formData.description} 
                onChange={(e) => setFormData({ ...formData, description: e.target.value })} 
                placeholder="Describe the dish..."
              />
            </div>
          </div>

          <div className="flex gap-md pt-md border-t border-surface-variant">
            <button className="bg-primary text-on-primary font-body-md text-body-md px-lg py-md rounded-lg hover:scale-[1.02] transition-transform shadow-[0_4px_20px_rgba(0,0,0,0.08)]" onClick={handleSave}>
              {editingItem ? 'Update Item' : 'Add Item'}
            </button>
            <button
              className="bg-surface-container-high text-on-surface-variant font-body-md text-body-md px-lg py-md rounded-lg hover:bg-surface-variant transition-colors"
              onClick={() => {
                setShowAddForm(false);
                setEditingItem(null);
                setImageFile(null);
                setImagePreview('');
              }}
            >
              Cancel
            </button>
          </div>
        </section>
      ) : null}

      {/* Category Tabs */}
      {!showAddForm && menuItems.length > 0 && (
        <div className="flex gap-md overflow-x-auto pb-sm mb-xxl border-b border-outline-variant no-scrollbar">
          {categories.map(cat => (
            <button 
              key={cat || 'unnamed'}
              onClick={() => setActiveCategory(cat || '')}
              className={`px-md py-sm font-label-caps text-label-caps whitespace-nowrap transition-colors ${
                activeCategory === cat 
                  ? 'text-primary border-b-2 border-primary' 
                  : 'text-on-surface-variant hover:text-primary'
              }`}
            >
              {cat || 'Uncategorized'}
            </button>
          ))}
        </div>
      )}

      {/* Menu Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg">
        {menuItems.length === 0 && !showAddForm ? (
          <p className="col-span-full font-body-md text-on-surface-variant text-center py-xxl bg-surface-container-lowest rounded-[24px] border border-outline-variant border-dashed">
            No menu items yet. Click &quot;Add New Item&quot; to create your first offering.
          </p>
        ) : (
          filteredItems.map((item) => (
            <div key={item.id} className={`bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col gap-md transition-opacity ${!item.is_available ? 'opacity-75' : ''}`}>
              <div className="relative h-40 rounded-lg overflow-hidden bg-surface-container">
                {item.image_url ? (
                  <Image src={resolveMediaUrl(item.image_url)} alt={item.name || 'Menu item'} fill className="object-cover" sizes="(min-width: 1024px) 30vw, 100vw" />
                ) : (
                  <div className="h-full flex items-center justify-center text-on-surface-variant">
                    <span className="material-symbols-outlined text-[40px]">restaurant</span>
                  </div>
                )}
              </div>
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface pr-md">{item.name || 'Untitled item'}</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant line-clamp-3 mt-xs min-h-[60px]">{item.description || 'No description provided.'}</p>
                </div>
                <div className="flex flex-col gap-sm">
                  <button 
                    className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-primary-fixed transition-colors"
                    onClick={() => {
                      setEditingItem(item);
                      setFormData({
                        name: item.name || '',
                        description: item.description || '',
                        price: item.price || '',
                        category: item.category || '',
                        is_available: item.is_available !== false,
                      });
                      setImageFile(null);
                      setImagePreview(item.image_url || '');
                      setShowAddForm(true);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    title="Edit Item"
                  >
                    <span className="material-symbols-outlined text-[20px]">edit</span>
                  </button>
                  <button 
                    className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error-container transition-colors"
                    onClick={() => void handleDelete(item.id)}
                    title="Delete Item"
                  >
                    <span className="material-symbols-outlined text-[20px]">delete</span>
                  </button>
                </div>
              </div>
              
              <div className="mt-auto flex justify-between items-center pt-md border-t border-surface-variant">
                <span className="font-data-mono text-data-mono text-primary font-bold">Rs. {item.price}</span>
                <div className="flex items-center gap-sm">
                  <span className={`font-label-caps text-label-caps ${item.is_available ? 'text-on-surface-variant' : 'text-error font-bold'}`}>
                    {item.is_available ? 'In Stock' : 'Out of Stock'}
                  </span>
                  <label className="relative inline-flex items-center cursor-pointer" title="Toggle availability">
                    <input 
                      type="checkbox" 
                      className="sr-only peer" 
                      checked={item.is_available}
                      onChange={async (e) => {
                        try {
                          await api.patch(`/restaurants/manage/${restaurant?.id}/menu-items/${item.id}/`, {
                            is_available: e.target.checked
                          });
                          setMenuItems((current) =>
                            current.map((i) =>
                              i.id === item.id ? { ...i, is_available: e.target.checked } : i
                            )
                          );
                        } catch (err) {
                          setError(getApiErrorMessage(err, 'Failed to update availability'));
                        }
                      }}
                    />
                    <div className="w-11 h-6 bg-surface-variant peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                  </label>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
