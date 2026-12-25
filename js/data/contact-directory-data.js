import { CONTACT_CATEGORY_DEFS } from './contacts-seed-data.js';
import { getContacts }           from './db.js';
export { CONTACT_CATEGORY_DEFS };
const GROUP_DEFS = [
{ key: 'transport',           label: 'المواصلات العامة والنقل', description: 'باصات وسفر بين المدن، نقل المواد وصيانة السيارات', icon: 'bus',             categoryKeys: ['transport'] },
{ key: 'electrical-plumbing', label: 'صيانة الكهرباء والسباكة', description: 'كهرباء وطاقة شمسية وسباكة',                         icon: 'zap',             categoryKeys: ['electrical-plumbing'] },
{ key: 'blacksmith',          label: 'الحدادة',                 description: 'أبواب ونوافذ وأعمال الحديد',                        icon: 'hammer',          categoryKeys: ['blacksmith'] },
{ key: 'building',            label: 'البنائون وأدوات البناء',  description: 'بنائون ومواد وأدوات البناء',                        icon: 'building-2',      categoryKeys: ['building'] },
{ key: 'committees',          label: 'إدارات ولجان',            description: 'لجان القرية والمساجد والمدارس والجهات العامة',       icon: 'landmark',        categoryKeys: ['committees'] },
{ key: 'shops',               label: 'متاجر ومحلات',            description: 'المتاجر والأغذية والمنتجات المحلية',                 icon: 'store',           categoryKeys: ['shops'] },
{ key: 'crafts',              label: 'حرف ومهن',                description: 'الحرف اليدوية والخدمات الفنية',                      icon: 'wrench',          categoryKeys: ['crafts'] },
{ key: 'event-associations',  label: 'جمعيات المناسبات',        description: 'جمعيات الأفراح والمناسبات',                          icon: 'heart-handshake', categoryKeys: ['event-associations'] },
];
export async function getContactCategoriesWithContacts() {
const allContacts = await getContacts();
return CONTACT_CATEGORY_DEFS.map(def => ({
...def,
contacts: allContacts.filter(c => c.categoryKey === def.key),
}));
}
export async function getContactIndexItems() {
const categories = await getContactCategoriesWithContacts();
const byKey = Object.fromEntries(categories.map(c => [c.key, c]));
const items = [];
GROUP_DEFS.forEach(group => {
const cats = group.categoryKeys.map(k => byKey[k]).filter(Boolean);
items.push({
key:         group.key,
label:       group.label,
description: group.description,
icon:        group.icon,
contacts:    cats.flatMap(c => c.contacts),
categories:  cats.map(c => ({ key: c.key, label: c.label, icon: c.icon, contacts: c.contacts })),
variant:     'default',
});
});
return items;
}
