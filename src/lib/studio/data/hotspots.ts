/**
 * Campus Stage hotspot data for Gedung A10.
 *
 * Anchors are calibrated approximate anchors, normalized to the model's
 * bounding box: x/y/z each in [-1, 1], where (0, 0, 0) is the box center and
 * +/-1 touches the box faces. They are eyeballed from the building's massing,
 * not measured in a 3D editor, so they land on the right facade/roof zone but
 * may sit a few percent off the exact architectural detail. Tweak the numbers
 * here if a pin needs to move; nothing else in the viewer needs to change.
 */
import type { BuildingHotspot } from '../types';

/** One projected hotspot pin, in CSS pixels relative to the 3D canvas. */
export interface HotspotProjection {
	id: string;
	x: number;
	y: number;
	visible: boolean;
}

export const BUILDING_HOTSPOTS: BuildingHotspot[] = [
	{
		id: 'logo-unesa',
		label: 'Logo UNESA',
		title: 'Logo UNESA',
		description:
			'Lambang UNESA menempel di fasad utama Gedung A10, penanda bahwa kampus ini berada di bawah Universitas Negeri Surabaya.',
		anchor: { x: -0.34, y: 0.42, z: 0.92 },
		assistantLine: 'Logo UNESA ada di fasad depan. Dari sini kita mulai tur Gedung A10!'
	},
	{
		id: 'sayap-informatika',
		label: 'Sayap Informatika',
		title: 'Sayap Teknik Informatika',
		description:
			'Sayap gedung yang jadi markas mahasiswa Teknik Informatika: ruang kelas, laboratorium, dan tempat kerja proyek.',
		anchor: { x: 0.8, y: 0.06, z: 0.38 },
		assistantLine: 'Sayap kanan ini markas Teknik Informatika. Kelas dan lab ada di sepanjang koridor.'
	},
	{
		id: 'pintu-utama',
		label: 'Pintu Utama A10',
		title: 'Pintu Utama A10',
		description:
			'Pintu masuk utama Gedung A10, gerbang menuju lantai kelas dan ruang praktikum mahasiswa.',
		anchor: { x: 0, y: -0.52, z: 0.95 },
		assistantLine: 'Ini pintu utama A10. Masuk lewat sini untuk ke kelas dan lab.'
	},
	{
		id: 'atap-terakota',
		label: '4 Atap Terakota',
		title: '4 Atap Terakota',
		description:
			'Empat puncak atap terakota khas arsitektur kampus, siluet yang langsung dikenali dari halaman depan.',
		anchor: { x: 0.08, y: 0.9, z: -0.12 },
		assistantLine: 'Empat atap terakota di puncak gedung. Siluetnya jadi ikon A10 dari jauh.'
	}
];
