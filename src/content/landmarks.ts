import type { Pt } from '../data'

export type Kind = 'gate' | 'tower' | 'bastion' | 'temple' | 'church' | 'mosque' | 'lighthouse' | 'museum' | 'house' | 'tree' | 'hospital' | 'rock' | 'square'

export interface Landmark {
  id: string
  name: string
  year: string
  kind: Kind
  /** Where it is, and where a visitor stands to see it. */
  at: Pt
  visit: Pt
  /** What to face on arrival, if not the landmark itself. */
  look?: Pt
  /** Metres above the ground to aim the view at. */
  aim?: number
  line: string
  story: string[]
  tip: string
  source: string
}

const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`

/** In walking order: once round the walls, then back through the middle of town. */
export const LANDMARKS: Landmark[] = [
  {
    id: 'main-gate', name: 'Main Gate', year: '1873', kind: 'gate', at: [-90, -333], visit: [-97, -361], aim: 5,
    line: 'The way in between the Moon and Sun bastions.',
    story: [
      'For two centuries everyone entered from the harbour side, through the Old Gate. When Galle became the administrative centre of the south, one gate was not enough, and the British opened this one in 1873.',
      'It cuts straight through the northern rampart, the strongest side of the fort and the only one that faces land.',
    ],
    tip: 'Climb the grass bank just inside for your first view from the walls.',
    source: wiki('Galle_Fort'),
  },
  {
    id: 'clock-tower', name: 'Clock Tower', year: '1883', kind: 'tower', at: [-202, -312.5], visit: [-187, -289], aim: 13,
    line: 'A thank-you to a doctor, 25.3 metres high.',
    story: [
      'The people of Galle paid for this tower by public subscription in memory of Dr Peter Daniel Anthonisz, a surgeon born in the town. The plate thanks him for “his skill and benevolence in relieving human suffering”.',
      'The clock itself was the gift of a single grateful patient, Mudaliyar Samson de Abrew Rajapakse.',
    ],
    tip: 'The hands here show the real time in Galle right now.',
    source: wiki('Galle_Clock_Tower'),
  },
  {
    id: 'moon-bastion', name: 'Moon Bastion', year: '1667', kind: 'bastion', at: [-205, -345], visit: [-201, -395], look: [-99, -482], aim: 0,
    line: 'The middle of the three great northern bastions.',
    story: [
      'The Portuguese built three bastions here, São Jago, Conceição and Santo António. The Dutch rebuilt them and gave them names from the sky: Sun, Moon and Star.',
      'The ground they once guarded is now the Galle International Cricket Stadium.',
    ],
    tip: 'On match days you can see the cricket from the wall.',
    source: wiki('Galle_Fort'),
  },
  {
    id: 'temple', name: 'Sudharmalaya Temple', year: '1889', kind: 'temple', at: [-174, 21], visit: [-193, 14], aim: 4,
    line: 'The only Buddhist temple inside the fort.',
    story: [
      'The temple was built in 1889 on land given by a local benefactor, Mudaliyar Wickramasinghe. It is said to stand where the Portuguese had a Roman Catholic church.',
      'That history may be why the white front looks more like a church than a temple, with a stupa beside it.',
    ],
    tip: 'Cover shoulders and knees, and leave your shoes at the entrance.',
    source: 'https://www.lonelyplanet.com/points-of-interest/sudharmalaya-temple/1493550',
  },
  {
    id: 'triton-bastion', name: 'Triton Bastion', year: 'Dutch era', kind: 'bastion', at: [-90, 241], visit: [-104.5, 241.5], look: [-190, 260], aim: -4,
    line: 'Once a windmill, now the place for sunset.',
    story: [
      'A windmill on this bastion drew water up from the sea, and the water was sprinkled on the streets to keep the dust down.',
      'It faces the open ocean to the south-west, which makes it one of the best places on the walls to watch the sun go down.',
    ],
    tip: 'Switch the time to sunset with the sun button at the top.',
    source: wiki('Galle_Fort'),
  },
  {
    id: 'flag-rock', name: 'Flag Rock', year: 'Dutch era', kind: 'rock', at: [72, 386.6], visit: [72.4, 371.5], look: [72, 388], aim: 0,
    line: 'The southern tip, where ships were warned off the reef.',
    story: [
      'This was the signalling station. Ships coming in were warned about the rocks in the bay, and musket shots were fired from Pigeon Island nearby to make sure they noticed.',
      'A Dutch minister who served here in the 1650s described a cannon on the ramparts and a lantern on the rock to guide sailors.',
    ],
    tip: 'Stay behind the parapet. The drop to the rocks is a long one.',
    source: wiki('Galle_Lighthouse'),
  },
  {
    id: 'mosque', name: 'Meeran Jumma Mosque', year: '1904', kind: 'mosque', at: [199, 284], visit: [191, 317], aim: 7,
    line: 'A mosque dressed as a baroque church.',
    story: [
      'Ahamed Haji Ismail commissioned the present building in 1904. It mixes Victorian and baroque shapes with Islamic detail, and the front carries the year 1325 Hijri.',
      'It is named after Meeran Saheb of Nagore in South India, honoured as the patron saint of sailors to and from Sri Lanka.',
    ],
    tip: 'It is a working mosque. Ask before going in, dress modestly and avoid prayer times.',
    source: wiki('Meeran_Jumma_Mosque'),
  },
  {
    id: 'lighthouse', name: 'Galle Lighthouse', year: '1939', kind: 'lighthouse', at: [273.8, 292.8], visit: [243, 306], aim: 13,
    line: 'Sri Lanka’s oldest light station.',
    story: [
      'The first lighthouse, raised in 1848, was built of cast-iron plates shipped from England. Fire destroyed it in the 1930s.',
      'The concrete tower you see went up in 1939, about 100 metres away. It is 26.5 metres high, and its first lens floated in a bath of mercury to turn without friction.',
    ],
    tip: 'The low sun lights this side late in the day. Switch to night to see the beam.',
    source: wiki('Galle_Lighthouse'),
  },
  {
    id: 'aurora-bastion', name: 'Aurora Bastion', year: 'Dutch era', kind: 'bastion', at: [320, 96], visit: [329, 96], look: [420, 90], aim: -4,
    line: 'Named for the dawn.',
    story: [
      'Aurora was the Roman goddess of the dawn. The bastion points due east across the harbour, and is believed to be named for having the best sunrise in the fort.',
      'The green headland across the water is Rumassala.',
    ],
    tip: 'Early morning here is quiet, cool and clear.',
    source: 'https://amazinglanka.com/wp/galle-fort/',
  },
  {
    id: 'dutch-hospital', name: 'Old Dutch Hospital', year: '1600s', kind: 'hospital', at: [291, 45], visit: [312, 68], aim: 4,
    line: 'Long verandas built to catch the sea air.',
    story: [
      'The Dutch East India Company cared for its officers and seafarers here, close to the harbour. The walls are coral stone, and colonnaded verandas run along both sides.',
      'It has since been a barracks, a government office and the town hall. Today it holds shops and restaurants.',
    ],
    tip: 'Walk the veranda on the sea side for the harbour view.',
    source: wiki('Old_Dutch_Hospital,_Galle'),
  },
  {
    id: 'breadfruit', name: 'Akersloot Bastion', year: '1759', kind: 'tree', at: [325, -21.6], visit: [313, -18], aim: 4,
    line: 'Home of an old and famous breadfruit tree.',
    story: [
      'The tree here is reputed to be the oldest breadfruit tree in Sri Lanka, from the first ones the Dutch brought.',
      'The story goes that the Dutch hoped this “heaty” fruit would make people ill. Cooks mixed it with coconut instead, and it became a favourite across the island.',
    ],
    tip: 'Look for breadfruit curry, called del, on local menus.',
    source: wiki('Galle_Fort'),
  },
  {
    id: 'court-square', name: 'Court Square', year: 'Still in use', kind: 'square', at: [240, -52], visit: [222, -14], look: [243, -62], aim: 4,
    line: 'Big shade trees and working courts.',
    story: [
      'The courts around this square still sit, so on a weekday you may share the shade with people waiting for a case.',
      'The long building on the west side was once a barracks for Malay soldiers.',
    ],
    tip: 'A good place to get out of the sun at midday.',
    source: 'https://www.openstreetmap.org/way/137294927',
  },
  {
    id: 'zwart-bastion', name: 'Zwart Bastion', year: '1580s', kind: 'bastion', at: [265, -200], visit: [272.5, -216.5], look: [300, -300], aim: -4,
    line: 'The Black Fort, the oldest part of the walls.',
    story: [
      'In 1588 the Portuguese built a small fort of palm trunks and mud and called it Santa Cruz. This bastion, guarding the harbour, is what survives of their work.',
      'Zwart is Dutch for black. When the Dutch took Galle in 1640 they went on to ring the whole peninsula with thirteen more bastions.',
    ],
    tip: 'Look north from here along the curve of the bay.',
    source: wiki('Galle_Fort'),
  },
  {
    id: 'old-gate', name: 'Old Gate', year: '1669', kind: 'gate', at: [172.9, -100], visit: [176, -87], aim: 4,
    line: 'Two coats of arms, one on each side.',
    story: [
      'The Dutch finished this gate in 1669, with a drawbridge and a ditch in front. On the town side is the crest of their East India Company: a rooster on a rock, two lions and the letters VOC.',
      'After 1796 the British moved that crest indoors and put the arms of King George III on the outside.',
    ],
    tip: 'Walk through and look back up to compare the two.',
    source: wiki('Galle_Fort'),
  },
  {
    id: 'maritime-museum', name: 'Maritime Museum', year: '1671', kind: 'museum', at: [138, -98], visit: [126, -73], look: [134, -96], aim: 4,
    line: 'A spice warehouse as long as a street.',
    story: [
      'The Dutch stored spices and ship equipment in this great warehouse, built into the thickness of the rampart itself.',
      'The museum opened here in 1992. The 2004 tsunami flooded it and swept away most of its finds, and it reopened after a long rebuild.',
    ],
    tip: 'Go in for finds from shipwrecks in the bay.',
    source: wiki('National_Maritime_Museum_(Galle)'),
  },
  {
    id: 'queens-house', name: 'Queen’s House', year: '1683', kind: 'house', at: [104, -58], visit: [112, -79], aim: 4,
    line: 'Where the Dutch commander lived.',
    story: [
      'Built in 1683 for the chief commander of the Dutch East India Company in Galle. The British kept it as a residence and gave it its present name.',
      'It became too costly to keep, and was sold at auction in the 1870s. It is still in private hands.',
    ],
    tip: 'You can admire the front from Queen’s Street.',
    source: 'https://i-discoverasia.com/walks/fort-architecture/locations/governors-mansion',
  },
  {
    id: 'all-saints', name: 'All Saints’ Church', year: '1871', kind: 'church', at: [63, -29], visit: [33, -44], aim: 6,
    line: 'English Gothic, adjusted for the heat.',
    story: [
      'The Anglicans of Galle used to borrow the Dutch church. Their own was consecrated on 21 February 1871, designed by James Smither, who later drew the National Museum in Colombo.',
      'It replaced a courthouse, and the altar is said to stand where the gallows were. The present bell came from a ship, the Ocean Verity.',
    ],
    tip: 'Step in for the timber arches and the Burmese teak pews.',
    source: wiki('All_Saints%27_Church,_Galle'),
  },
  {
    id: 'groote-kerk', name: 'Groote Kerk', year: '1755', kind: 'church', at: [25, -106], visit: [44, -126], aim: 6,
    line: 'The Dutch Reformed Church, on the highest ground in the fort.',
    story: [
      'Commander Casparus de Jong and his wife Geertruyda paid for the church in thanks for a daughter they had waited many years for. She was baptised here on 24 August 1755, once it was finished.',
      'The floor is paved with gravestones from the old Dutch cemetery, and the organ dates from 1760.',
    ],
    tip: 'Look down as you walk. The carved stones underfoot are the best thing here.',
    source: wiki('Groote_Kerk,_Galle'),
  },
  {
    id: 'amangalla', name: 'Amangalla', year: '1684', kind: 'house', at: [10, -154], visit: [35, -166], aim: 5,
    line: 'A hotel since the days of the steamships.',
    story: [
      'It began in 1684 as headquarters for the Dutch commanders. From 1865 it was the New Oriental Hotel, taking in passengers on their way between Europe and the East, and it kept that name for 140 years.',
      'The name Amangalla joins aman, peace, with Galla, the Sinhala name for Galle.',
    ],
    tip: 'Thinking of tea on the veranda? Ask the hotel first whether it is open to visitors that day.',
    source: wiki('Amangalla'),
  },
  {
    id: 'national-museum', name: 'National Museum', year: '1656', kind: 'museum', at: [8, -190], visit: [27, -194], aim: 3,
    line: 'The oldest Dutch building still standing in the fort.',
    story: [
      'Built in 1656 as a store for the garrison, later the billiard room of the hotel next door, and a museum since 31 March 1986.',
      'Inside are turtle-shell jewellery, Beeralu lace, carved masks, Dutch furniture and a gallery on trade with China.',
    ],
    tip: 'It is small. Half an hour is enough.',
    source: wiki('National_Museum_of_Galle'),
  },
  {
    id: 'sun-bastion', name: 'Sun Bastion', year: '1667', kind: 'bastion', at: [-6, -358], visit: [17, -393.5], look: [90, -470], aim: -3,
    line: 'The last stop, above the harbour road.',
    story: [
      'The eastern of the three northern bastions looks both ways: over the cricket ground, and down to the fishing harbour.',
      'You have now been right round a fort of 14 bastions. It has been a World Heritage Site since 1988.',
    ],
    tip: 'From here it is a short walk back to the Main Gate.',
    source: 'https://whc.unesco.org/en/list/451/',
  },
]

/** Where the street names come from. */
export const STREET_NOTES: Record<string, string> = {
  'Pedlar Street': 'Named after the Moorish pedlars who traded here',
  'Lighthouse Street': 'Named after the lighthouse lost to fire in the 1930s',
  'Hospital Street': 'The surgeon, the hospital and its medical garden were here',
  'Leyn Baan Street': 'Old Rope-Walk Street, where coir rope was made',
  'Church Street': 'Named after a church pulled down in the 17th century',
  'Parrawa Street': 'Named after the Parawa fishermen and traders from South India',
  'Chando Street': 'Named after the toddy tappers',
}

/** True where a tree or lamp post would stand between a visitor and the sight they came for. */
export function spoilsView(x: number, z: number) {
  return LANDMARKS.some(({ visit: [vx, vz], at, look }) => {
    const [ax, az] = look ?? at
    const d = Math.hypot(ax - vx, az - vz) || 1
    const along = ((x - vx) * (ax - vx) + (z - vz) * (az - vz)) / d
    const aside = Math.abs((x - vx) * (az - vz) - (z - vz) * (ax - vx)) / d
    return Math.hypot(x - vx, z - vz) < 5 || (along > 0 && along < Math.min(d, 28) && aside < 2.5 + along * 0.12)
  })
}
