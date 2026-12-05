/** Tulong — gabay sa paggamit (Help & About editorial pass, 2026-11-18). */
export default {
  title: 'Paano ka namin matutulungan?',
  lead: 'Praktikal na gabay sa pag-report ng alaga, pag-unawa sa posibleng tugma, at ligtas na pag-aabot.',
  searchLabel: 'Maghanap sa tulong',
  placeholderLong: 'Maghanap, hal. larawan, tugma o pag-aabot',
  placeholderShort: 'Maghanap sa tulong',
  resultsMatch: { one: '{count} sagot ang tugma sa “{query}”', other: '{count} sagot ang tugma sa “{query}”' },
  resultsNone: 'Walang sagot na tugma sa “{query}”. Subukan ang ibang salita, o tingnan ang mga paksa sa ibaba.',
  clearSearch: 'Burahin ang hinahanap',
  tasksLabel: 'Mga karaniwang gawain',
  tasks: {
    lost: 'I-report ang nawawalang alaga',
    found: 'I-report ang natagpuang alaga',
    browse: 'Tingnan ang mga report',
    mine: 'Mga Report Ko',
  },
  topicsLabel: 'Mga paksa ng tulong',
  rail: {
    reporting: 'Pag-report',
    matches: 'Mga tugma',
    verification: 'Beripikasyon',
    safety: 'Kaligtasan',
    privacy: 'Privacy',
    account: 'Account',
    questions: 'Mga tanong',
  },
  reporting: {
    title: 'Pag-report ng alaga',
    lead: 'Epektibo ang report kapag nakikilala ng ibang tao ang hayop mula rito. Ito ang mga bahaging pinakamahalaga.',
    lostTitle: 'Nawawala',
    lostBody:
      'Ibigay ang mga detalyeng masusuri agad ng ibang tao: kulay at mga marka, laki, kwelyo, at anumang kakaiba gaya ng peklat, baluktot na tainga o maikling buntot. Idagdag ang lugar kung saan huling nakita ang alaga mo, ang petsa at tinatayang oras.',
    foundTitle: 'Natagpuan',
    foundBody:
      'Hindi mo kailangan ng pangalan — hindi kailanman humihingi nito ang report ng natagpuan. Sapat na ang uri ng hayop, kulay, laki at kung saan mo ito natagpuan. Magtago ng isang palatandaan, para masabi ito ng tunay na may-ari mamaya.',
    photoTitle: 'Larawang nakatutulong',
    photoAlt: 'Isang maliit na kulay-tsokolateng Shih Tzu na nakaupo sa sahig na may tiles, kita ang buong katawan',
    photoLabels: ['Buong hayop', 'Maliwanag', 'Malinaw na marka', 'Ibang anggulo'],
    photoTips: [
      'Ipakita ang buong hayop hangga’t maaari.',
      'Gumamit ng liwanag ng araw o maliwanag na silid kung maaari.',
      'Isama ang mga markang nagpapaiba sa alaga mo.',
      'Magdagdag ng ibang anggulo kung may hindi nakuha ang isang larawan.',
    ],
    locationTitle: 'Lugar, hindi address',
    locationBody:
      'Lungsod at tinatayang lugar ang ipinapakita ng report, hindi kailanman address ng bahay. Ganito inilalarawan ng mga tao kung saan nakita ang alaga, at hindi nito inilalantad ang bahay mo sa pampublikong pahina.',
    reviewTitle: 'Sinusuri bago ilathala',
    reviewBody:
      'Sinusuri ng isang Pet Coordinator ang bawat bagong report bago ito makita ng iba. Kung hindi ito maaprubahan, sasabihin sa iyo kung bakit, at maaari mo itong i-edit at ipasa ulit.',
    revisionsTitle: 'Pagbabago sa nakalathalang report',
    revisionsBody:
      'Dumadaan muna sa isang Pet Coordinator ang mga pagbabago sa nakalathalang report. Hangga’t hindi naaaprubahan, ang naaprubahang bersyon pa rin ang nakikita ng iba. Habang may bukas na posibleng tugma, hindi binabago ang mga detalye para manatiling tama ang tugma.',
    draftsTitle: 'Hindi pa tapos?',
    draftsBody: 'Gamitin ang I-save ang draft at tapusin ito mamaya sa Mga Report Ko. Hindi kasama sa draft ang mga larawan — idagdag ulit ang mga ito bago mo ipasa.',
    lifecycleTitle: 'Mula draft hanggang mailathala',
  },
  matches: {
    title: 'Pag-unawa sa posibleng tugma',
    lead: 'Kapag magkahawig ang report ng nawawala at ng natagpuan, maaaring imungkahi ng Paws&Found na iisang alaga ang mga ito. Tatlong magkaibang bagay ang nasa likod ng mungkahing iyon.',
    scoreTitle: 'Match score',
    scoreOf: 'Mga detalye ng report',
    scoreBody:
      'Kinukumpara ang sinasabi ng dalawang report: uri ng hayop, lahi, kulay, laki, ang lapit ng mga lugar at petsa, at mga natatanging katangian. Ipinapakita ng bawat tugma kung aling mga detalye ang nagtugma at alin ang hindi.',
    visualTitle: 'Visual similarity',
    visualOf: 'Mga larawan ng alaga',
    visualBody:
      'Kinukumpara ang mga larawan sa dalawang report. Lumalabas ito kapag may larawan ang dalawa, at maaaring may tulong ng AI. Hindi patunay ang magkahawig na larawan na iisang alaga ang nasa dalawang report.',
    possibleTitle: 'Posibleng Tugma',
    possibleOf: 'Mungkahi, hindi patunay',
    possibleBody:
      'Mungkahi na maaaring magkaugnay ang dalawang report — hindi kailanman konklusyon. Maaari mong sabihing maaaring alaga mo ito, o na hindi.',
    lostLabel: 'Report ng nawawala',
    foundLabel: 'Report ng natagpuan',
    evidence: 'Ang nag-uugnay sa dalawang report',
    flowSteps: ['Nagmumungkahi ang Paws&Found', 'Tumutugon ang mga nag-report', 'Nagpapatunay ang isang Pet Coordinator'],
    nextTitle: 'Ang susunod na mangyayari',
    nextBody:
      'Kapag humiling ang isang nag-report na suriin ang tugma, sinusuri ng isang Pet Coordinator ang dalawang report, maaaring humingi sa inyong dalawa ng dagdag na impormasyon, at kinukumpirma o itinuturing na hindi tugma ang mga ito.',
  },
  verification: {
    title: 'Beripikasyon at ligtas na pag-aabot',
    lead: 'Bago magkita ang sinuman, tumutulong ang isang Pet Coordinator na kumpirmahin kung kanino ang alaga.',
    proofTitle: 'Ang maituturing na patunay',
    proofBody:
      'Mga naunang larawan, rekord ng beterinaryo, o paglalarawan ng detalyeng hindi kailanman inilathala — kaya hinihiling sa mga nakatagpo na magtago ng isa.',
    whoTitle: 'Sino ang nakakakita nito',
    whoBody: 'Ang mga Pet Coordinator lang na humahawak sa kaso ang nakakakita ng impormasyon sa beripikasyon. Hindi ito kailanman lumalabas sa pampublikong pahina ng report.',
  },
  safety: {
    title: 'Bago ka makipagkita kaninuman',
    lead: 'Apat na bagay na dapat ayusin bago ang pag-aabot, kukuha ka man o magbabalik ng alaga.',
    rules: {
      public: 'Makipagkita sa pampublikong lugar, at magsama ng kakilala',
      publicBody:
        'Barangay hall, beterinaryong klinika, mataong kapihan. Walang dahilan para sa bahay ng sinuman gawin ang pag-aabot.',
      daylight: 'Sa liwanag ng araw lang',
      daylightBody: 'Ayusin ito sa oras na bukas ang napiling lugar at may ibang tao sa paligid.',
      holdBack: 'Magtago ng isang detalye',
      holdBackBody: 'Kung nakatagpo ka ng alaga, itago mo ang isang palatandaan. Masasabi ito ng tunay na may-ari.',
      onPlatform: 'Panatilihin ito sa Paws&Found',
      onPlatformBody:
        'Kung may nagpupumilit na ilipat ang usapan sa pribado bago mapatunayan ang pagmamay-ari, dahilan iyon para magdahan-dahan.',
    },
    ready: 'Naayos na ang apat. Handa ka nang ayusin ang pag-aabot.',
    progress: { one: '{count} sa {total} ang naayos', other: '{count} sa {total} ang naayos' },
    custody:
      'Hindi kumukuha ng kustodiya ng anumang hayop ang Paws&Found, at hindi dumadalo sa pag-aabot ang mga Pet Coordinator. Tumutulong ang isang coordinator na patunayan ang pagmamay-ari bago magpalitan ng detalye ng pakikipag-ugnayan, pero kayong dalawa ang magkikita.',
  },
  privacy: {
    title: 'Ang ipinapakita ng report tungkol sa iyo',
    facts: [
      'Hindi kailanman ipinapakita ang numero ng telepono mo sa report, sa card o sa mapa. Nakikita ito ng Pet Coordinator kapag sinusuri ang isang posibleng tugma.',
      'Ipinapakita lang ang email address mo kung pipiliin mong ibahagi ito, report por report, at sa mga naka-sign in na miyembro lang.',
      'Tinatayang lugar ang lokasyon ng report, iginuguhit bilang bilog sa mapa at hindi bilang pin sa pinto mo.',
      'Walang pagmemensahe sa pagitan ng mga miyembro; tumutulong ang isang Pet Coordinator kapag kailangang makipag-ugnayan.',
    ],
    flagTitle: 'May mali sa isang report?',
    flagBody:
      'May aksyong “I-report ang listing na ito” sa bawat pahina ng report. Pumili ng dahilan — maling report, spam, scam, panliligalig, hindi angkop na nilalaman, doble o iba pa — at susuriin ito ng isang administrator.',
    privacyLink: 'Privacy Notice',
    disclaimerLink: 'Disclaimer',
  },
  account: {
    title: 'Ang account at mga report mo',
    lockedTitle: 'Naka-lock o sinuspindeng account',
    lockedBody:
      'Ang naka-lock ay tatlong sunud-sunod na maling password; ang sinuspinde ay itinigil ng isang administrator ang account. Alinman dito, ang Administrator ng Paws&Found lang, si {name}, ang makapagbabalik nito, at hindi ito naibabalik ng pag-reset ng password. Makipag-ugnayan sa {email} mula sa address na ginagamit mo sa pag-sign in. Maaari ka pa ring tumingin ng mga report nang hindi naka-sign in.',
    reportsTitle: 'Ang mga report mo',
    reportsBody: 'Nasa Mga Report Ko ang lahat ng isinumite mo — mga draft, mga report na sinusuri, mga nakalathalang report at ang mga pagbabago sa mga ito.',
    passwordTitle: 'Pagpapalit ng password',
    passwordBody:
      'Kung naka-sign in: buksan ang Profile, pagkatapos ang Account at seguridad, at piliin ang Ipadala ang link sa pag-reset. Kung hindi naka-sign in: piliin ang “Nakalimutan ang password?” sa pahina ng pag-sign in. Alinman dito, may link na ipapadala sa na-verify mong email; isang beses lang ito gumagana at mawawalan ng bisa pagkalipas ng isang oras. Kapag naitakda na ang bagong password, masa-sign out ka sa lahat ng device.',
  },
  faq: {
    title: 'Mga karaniwang tanong',
    groups: {
      reporting: {
        title: 'Pag-report',
        faqs: [
          {
            q: 'Kailangan ko ba ng larawan?',
            a: 'Hindi, pero ito ang pinakakapaki-pakinabang na maidadagdag mo. Ang malinaw na larawan ng buong hayop ang nakikilala ng mga tao, at ang kinukumpara sa isang posibleng tugma.',
          },
          {
            q: 'Maaari ko bang i-edit ang report pagkatapos itong i-file?',
            a: 'Oo, sa Mga Report Ko. Sinusuri ng isang Pet Coordinator ang mga pagbabago sa nakalathalang report bago palitan ang nakikita ng publiko, at hindi binabago ang mga detalye habang may bukas na posibleng tugma.',
          },
        ],
      },
      matches: {
        title: 'Mga tugma at beripikasyon',
        faqs: [
          {
            q: 'Ibig bang sabihin ng posibleng tugma ay natagpuan na ang alaga ko?',
            a: 'Hindi. Mungkahi lang ang posibleng tugma, hindi kailanman konklusyon. Ipinapakita ng bawat tugma kung aling mga detalye ang nagtugma at alin ang hindi, para ikaw mismo ang makapaghusga.',
          },
          {
            q: 'Ano ang dapat magpaingat sa akin?',
            a: 'Sinumang nagke-claim ng alaga nang hindi ito mailarawan, hindi masagot ang tanong tungkol sa detalyeng hindi inilathala, o nagpupumilit na ilipat ang usapan sa labas ng plataporma.',
          },
        ],
      },
      general: {
        title: 'Tungkol sa Paws&Found',
        faqs: [
          {
            q: 'Opisyal o bayad na serbisyo ba ang Paws&Found?',
            a: 'Hindi. Akademiko at hindi pangkomersyal itong proyekto ng mga estudyante, at walang kaugnayan sa anumang ahensya ng gobyerno, organisasyon para sa kapakanan ng hayop, beterinaryong klinika o negosyo para sa alaga.',
          },
          {
            q: 'Mapagkakatiwalaan ko ba ang lahat ng nasa report?',
            a: 'Isinusulat ang mga report ng mga taong nag-file ng mga ito. Sinusuri ng isang Pet Coordinator ang bawat isa bago ilathala pero hindi niya masusuri ang bawat detalye, kaya patunayan mo muna ang impormasyon bago kumilos.',
          },
          {
            q: 'Humahawak ba ng pera o pabuya ang Paws&Found?',
            a: 'Hindi. Hindi nagpoproseso ng anumang bayad ang Paws&Found at wala itong feature para sa pabuya. Ang pabuyang binanggit sa isang paglalarawan ay usapan ng mga taong sangkot. Huwag kailanman magbayad kaninuman para makita o mabawi ang alaga, at i-flag ang report na humihingi ng pera.',
          },
        ],
      },
    },
  },
  closing: {
    title: 'Kailangan pa ng tulong?',
    body: 'Magsimula sa gusto mong gawin. Laging nasa Mga Report Ko ang mga report mo at ang kalagayan ng mga ito.',
    learnMore: 'Alamin pa ang tungkol sa Paws&Found',
  },
  assistant: {
    title: 'Magtanong sa Help assistant',
    lead: 'Mula lang sa pahinang ito ng Tulong ang sagot, kasama ang link sa bahaging pinagmulan.',
    ask: 'Magtanong',
    askAgain: 'Magtanong ulit',
    asking: 'Naghahanap…',
    noMatch: 'Mukhang wala ito sa pahina ng Tulong. Subukan ang ibang salita, o tingnan ang mga paksa sa ibaba.',
    error: 'Hindi makasagot ang assistant ngayon. Gumagana pa rin ang resulta ng paghahanap sa itaas.',
    aiTitle: 'Mungkahing sagot',
    aiNote: 'Isinulat ng AI mula sa mga bahagi ng Tulong sa ibaba. Suriin ang bahaging iyon bago kumilos.',
    searchTitle: 'Ang pinakamalapit na bahagi ng Tulong',
    open: 'Buksan ang bahaging ito',
  },
  topics: {
    title: 'Magsimula rito',
    open: 'Basahin ito',
    reporting: 'Ano ang nagpapagana sa isang ulat: ang detalye, magandang larawan, ang lugar at ang mangyayari pagkatapos mong magpasa.',
    matches: 'Ano ang posibleng tugma, ano ang ibig sabihin ng iskor nito, at ano ang susunod.',
    verification: 'Paano sinusuri ang may-ari bago magkita ang sinuman.',
    safety: 'Apat na bagay na dapat ayusin bago ang pag-aabot.',
    privacy: 'Ano ang ipinapakita ng ulat tungkol sa iyo.',
    account: 'Mga naka-lock na account at ang iyong mga ulat.',
  },
  examples: [
    'Kailangan ko ba ng larawan para mag-ulat?',
    'Ano ang ibig sabihin ng iskor ng tugma?',
    'Paano ko mapapatunayang akin ang alaga?',
    'Saan dapat magkita para sa pag-aabot?',
  ],
  score: {
    title: 'Subukan: paano nabubuo ang iskor ng tugma',
    lead: 'Buksan at isara ang mga detalye para makita kung kailan nagiging posibleng tugma ang dalawang ulat. Ito ang tunay na timbang na ginagamit ng Paws&Found.',
    signalsLabel: 'Mga detalyeng nagtutugma',
    signals: { species: 'Parehong uri', location: 'Parehong lugar', breed: 'Lahi', color: 'Kulay', size: 'Laki', date: 'Malapit na petsa', characteristics: 'Marka' },
    reset: 'Ibalik ang halimbawa',
    threshold: '{value} ang kailangan',
    suggested: 'Posibleng tugma',
    below: 'Kulang pa',
    gated: 'Hindi ikinumpara',
    body: 'Sa 65 pataas, imumungkahi ang mga ulat sa parehong nag-ulat bilang posibleng tugma, kasama ang mga detalyeng nagtugma. Mungkahi pa rin lamang ito.',
    gatedBody: 'Kailangang magtugma ang uri at lugar bago ikumpara ang iba, kaya hindi kailanman imumungkahi ang dalawang ulat na magkaiba roon.',
    note: 'Halimbawa lamang. Walang nase-save o hinahanap dito.',
  },
  tryPrefix: 'Subukan: ',
  tryLabel: 'Subukan',
  quick: ['larawan', 'tugma', 'pag-aabot', 'naka-lock'],
  heroAlt: 'Isang kahel at puting pusa na nakahiga sa isang pasamano, nakatingin sa gilid',
}
