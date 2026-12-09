export const staffInformationPresets = [18, 24, 55] as const;

export type StaffInformationPreset = (typeof staffInformationPresets)[number];

export type StaffInformationControl = {
  key: string;
  label: string;
  type?: 'text' | 'textarea' | 'date' | 'number' | 'choice';
  options?: readonly { value: string; label: string }[];
  catalog?: 'race' | 'religion' | 'department' | 'nationality' | 'occupation' | 'country' | 'subject' | 'course';
  binding?: 'name' | 'id' | 'dateOfBirth' | 'nrcNumber' | 'race' | 'religion' | 'role' | 'department' | 'salary' | 'joined';
  readOnly?: boolean;
};

export type StaffInformationPoint = {
  key: string;
  label: string;
  fields: readonly StaffInformationControl[];
  repeatable?: boolean;
};

export type StaffInformationValues = Record<string, string | Record<string, string>[]>;

const catalogLabels: Partial<Record<NonNullable<StaffInformationControl['catalog']>, Record<string, string>>> = {
  race: {
    Bamar: 'ဗမာ',
    Chin: 'ချင်း',
    Kachin: 'ကချင်',
    Kayah: 'ကယား',
    Kayin: 'ကရင်',
    Mon: 'မွန်',
    Rakhine: 'ရခိုင်',
    Shan: 'ရှမ်း',
    Mixed: 'လူမျိုးစပ်',
    Other: 'အခြား',
    'Prefer not to say': 'မဖော်ပြလိုပါ',
  },
  religion: {
    Buddhism: 'ဗုဒ္ဓဘာသာ',
    Christianity: 'ခရစ်ယာန်ဘာသာ',
    Hinduism: 'ဟိန္ဒူဘာသာ',
    Islam: 'အစ္စလာမ်ဘာသာ',
    'Traditional beliefs': 'ရိုးရာယုံကြည်မှု',
    None: 'ဘာသာမဲ့',
    Other: 'အခြား',
    'Prefer not to say': 'မဖော်ပြလိုပါ',
  },
};

export function staffInformationCatalogLabel(catalog: NonNullable<StaffInformationControl['catalog']>, displayName: string) {
  const labels = catalogLabels[catalog];
  return labels && Object.hasOwn(labels, displayName) ? labels[displayName] : displayName;
}

const control = (key: string, label: string, type: StaffInformationControl['type'] = 'text'): StaffInformationControl => ({ key, label, type });
const notes = (key: string, label: string) => control(key, label, 'textarea');
const date = (key: string, label: string) => control(key, label, 'date');
const number = (key: string, label: string) => control(key, label, 'number');
const choice = (key: string, label: string, options: StaffInformationControl['options']): StaffInformationControl => ({ key, label, type: 'choice', options });
const catalog = (key: string, label: string, source: StaffInformationControl['catalog']): StaffInformationControl => ({ key, label, type: 'choice', catalog: source });
const catalogText = (key: string, label: string, source: StaffInformationControl['catalog']): StaffInformationControl => ({ key, label, type: 'text', catalog: source });

const group = (key: string, label: string, fields: readonly StaffInformationControl[]): StaffInformationPoint => ({ key, label, fields });
const field = (input: StaffInformationControl): StaffInformationPoint => group(input.key, input.label, [input]);
const records = (key: string, label: string, fields: readonly StaffInformationControl[]): StaffInformationPoint => ({ key, label, fields, repeatable: true });

const yesNo = [
  { value: 'yes', label: 'ရှိပါသည်' },
  { value: 'no', label: 'မရှိပါ' },
] as const;

const genderChoices = [
  { value: 'male', label: 'ကျား' },
  { value: 'female', label: 'မ' },
  { value: 'other', label: 'အခြား' },
  { value: 'undisclosed', label: 'မဖော်ပြလိုပါ' },
] as const;

const name: StaffInformationControl = { ...control('name', 'အမည်'), binding: 'name' };
const employeeId: StaffInformationControl = { ...control('id', 'ဝန်ထမ်းအမှတ်'), binding: 'id', readOnly: true };
const birthDate: StaffInformationControl = { ...date('dateOfBirth', 'မွေးသက္ကရာဇ်'), binding: 'dateOfBirth' };
const employeeRace: StaffInformationControl = { ...catalog('race', 'လူမျိုး', 'race'), binding: 'race' };
const employeeReligion: StaffInformationControl = { ...catalog('religion', 'ကိုးကွယ်သည့်ဘာသာ', 'religion'), binding: 'religion' };
const nationalId: StaffInformationControl = { ...control('nrcNumber', 'နိုင်ငံသားစိစစ်ရေးအမှတ်'), binding: 'nrcNumber' };
const role: StaffInformationControl = { ...control('role', 'ရာထူး / အလုပ်အကိုင်'), binding: 'role', readOnly: true };
const salary: StaffInformationControl = { ...number('salary', 'လစာနှုန်း (ကျပ်)'), binding: 'salary', readOnly: true };
const department: StaffInformationControl = { ...control('department', 'ဌာန'), binding: 'department', readOnly: true };
const raceAndReligion = [employeeRace, employeeReligion] as const;

const childhoodName = field(control('childhoodName', 'ငယ်နာမည်'));
const otherName = field(control('otherName', 'အခြားအမည်'));
const ageAndBirthDate = group('ageAndBirthDate', 'အသက် (မွေးသက္ကရာဇ်)', [birthDate]);
const birthplace = field(control('birthplace', 'မွေးဖွားရာဇာတိ'));
const currentAddress = field(notes('currentAddress', 'လက်ရှိနေရပ်လိပ်စာ'));
const permanentAddress = field(notes('permanentAddress', 'အမြဲတမ်းနေရပ်လိပ်စာ'));
const qualifications = field(notes('qualifications', 'ပညာအရည်အချင်း'));
const fatherName = control('fatherName', 'အဘအမည်');
const motherName = control('motherName', 'အမိအမည်');
const awardName = control('awardName', 'ဘွဲ့ထူး၊ ဂုဏ်ထူး သို့မဟုတ် တံဆိပ်အမည်');
const awardOrder = control('awardOrder', 'အမိန့်အမှတ်');
const awardYear = number('awardYear', 'ချီးမြှင့်သည့်ခုနှစ်');
const awardOrderDate = date('awardOrderDate', 'အမိန့်ထုတ်ပြန်သည့်ရက်စွဲ');
const period = [date('fromDate', 'စတင်သည့်ရက်စွဲ'), date('toDate', 'ပြီးဆုံးသည့်ရက်စွဲ')] as const;
const location = control('location', 'တည်နေရာ');
const rowName = control('name', 'အမည်');
const rowAddress = notes('address', 'နေရပ်လိပ်စာ');
const rowCitizenship = catalogText('citizenship', 'နိုင်ငံသားဖြစ်မှု', 'nationality');
const rowOccupation = catalogText('occupation', 'အလုပ်အကိုင်', 'occupation');
const rowRelationship = control('relationship', 'တော်စပ်ပုံ');
const rowRemark = notes('remark', 'မှတ်ချက်');
const rowDetails = notes('details', 'အသေးစိတ်အချက်အလက်');
const rowCountry = catalogText('country', 'သွားရောက်သည့်နိုင်ငံ', 'country');
const travelPurpose = notes('purpose', 'သွားရောက်သည့်အကြောင်းရင်း');
const travelFields = [...period, rowCountry, travelPurpose] as const;
const trainingFields = [catalogText('title', 'သင်တန်းအမည်', 'course'), ...period, location] as const;
const familyFields24 = [
  { ...rowName, label: 'အမည် (အခြားအမည်ရှိလျှင် ဖော်ပြရန်)' },
  rowRelationship, choice('gender', 'ကျား / မ', genderChoices), rowCitizenship, rowOccupation, rowAddress, rowRemark,
] as const;
const familyFields55 = [
  rowName, catalog('race', 'လူမျိုး', 'race'), catalog('religion', 'ကိုးကွယ်သည့်ဘာသာ', 'religion'),
  control('birthplace', 'ဇာတိ'), rowOccupation, rowAddress,
] as const;

const staff18: readonly StaffInformationPoint[] = [
  field(name),
  field(employeeId),
  group('dateOfBirth', 'မွေးနေ့ (ရက်၊ လ၊ နှစ်)', [birthDate]),
  group('raceAndReligion', 'လူမျိုး / ဘာသာ', raceAndReligion),
  field(fatherName),
  field(motherName),
  field(nationalId),
  records('spouse', 'ဇနီး / ခင်ပွန်း အမည်', [rowName]),
  records('children', 'သား / သမီး အမည်', [rowName]),
  group('currentAddress', 'လိပ်စာ', [{ ...currentAddress.fields[0], label: 'လိပ်စာ' }]),
  qualifications,
  group('currentEmployment', 'လက်ရှိရာထူး / လစာနှုန်း / ဌာန', [role, salary, department]),
  field(choice('bloodGroup', 'သွေးအုပ်စု', [
    { value: 'A+', label: 'အေ (+)' }, { value: 'A-', label: 'အေ (−)' },
    { value: 'B+', label: 'ဘီ (+)' }, { value: 'B-', label: 'ဘီ (−)' },
    { value: 'AB+', label: 'အေဘီ (+)' }, { value: 'AB-', label: 'အေဘီ (−)' },
    { value: 'O+', label: 'အို (+)' }, { value: 'O-', label: 'အို (−)' },
  ])),
  records('publicService', 'နိုင်ငံ့တာဝန်ထမ်းဆောင်မှုမှတ်တမ်း (စစ်ဘက် / နယ်ဘက်)', [control('positionAndDepartment', 'ရာထူး / ဌာန'), ...period, location]),
  records('domesticTraining', 'ပြည်တွင်းသင်တန်းများ တက်ရောက်မှု', trainingFields),
  records('internationalTraining', 'ပြည်ပသင်တန်းများ တက်ရောက်မှု', trainingFields),
  records('criminalRecords', 'ပြစ်မှုမှတ်တမ်း', [control('penalty', 'ပြစ်ဒဏ်'), notes('reason', 'ပြစ်ဒဏ်ချမှတ်ခံရသည့် အကြောင်းရင်း'), ...period]),
  records('awards', 'ချီးမြှင့်ခံရသည့် ဘွဲ့ထူး၊ ဂုဏ်ထူး တံဆိပ်များ', [awardName, awardOrder, awardYear]),
];

const staff24: readonly StaffInformationPoint[] = [
  field(name),
  childhoodName,
  otherName,
  ageAndBirthDate,
  birthplace,
  field(employeeReligion),
  group('race', 'လူမျိုး', [employeeRace, notes('raceDetails', 'မျိုးနွယ်စုနှင့် လူမျိုးစပ် အသေးစိတ်')]),
  group('nrcNumber', 'အမျိုးသားမှတ်ပုံတင်အမှတ်', [{ ...nationalId, label: 'အမျိုးသားမှတ်ပုံတင်အမှတ်' }]),
  field(control('foreignRegistration', 'နိုင်ငံခြားမှတ်ပုံတင်အမှတ် / နိုင်ငံခြားသားအဖြစ် အသိအမှတ်ပြုလက်မှတ်')),
  field({ ...role, label: 'အလုပ်အကိုင်' }),
  field(control('serviceDuration', 'အမှုထမ်းသက်')),
  currentAddress,
  permanentAddress,
  qualifications,
  records('spouseParentsAndSiblings', 'ဇနီး / ခင်ပွန်း၏ မိဘနှင့် မောင်နှမအရင်းများ', familyFields24),
  records('childrenAndSpouses', 'သားသမီးများနှင့် ၎င်းတို့၏ ဇနီး / ခင်ပွန်း', familyFields24),
  records('siblings', 'ကိုယ်ရေးရာဇဝင်တင်ပြသူ၏ မောင်နှမအရင်းများ', familyFields24),
  records('spouse', 'ဇနီး / ခင်ပွန်း', familyFields24),
  records('educationHistory', 'တက်ရောက်ခဲ့သည့် ကျောင်း၊ တက္ကသိုလ်နှင့် အသက်မွေးဝမ်းကျောင်းသင်တန်းများ', [
    ...period, control('institution', 'ကျောင်း / တက္ကသိုလ် / သင်တန်း'), location, control('level', 'အဆင့်အတန်း'),
  ]),
  records('formerEmployment', 'ယခင်လုပ်ကိုင်ခဲ့ဖူးသော အလုပ်ဌာနများ', [...period, control('department', 'အလုပ်ဌာန'), rowOccupation, rowRemark]),
  records('foreignTravel', 'နိုင်ငံခြားရောက်ဖူးခြင်း ရှိ / မရှိ', [
    choice('traveled', 'နိုင်ငံခြားရောက်ဖူးခြင်း', yesNo),
    ...travelFields,
    notes('trainingResult', 'သင်တန်းရလဒ်နှင့် အောင်မြင်သည့်အကြိမ်ရေ'),
    control('sponsor', 'ထောက်ပံ့သည့် အစိုးရ / အဖွဲ့အစည်း'),
  ]),
  records('parentsAndTheirSiblings', 'မိဘနှင့် မိဘ၏ မောင်နှမအရင်းများ', familyFields24),
  records('relativesAbroad', 'နိုင်ငံခြားရောက်နေသည့် ဆွေမျိုးများ', [
    rowName, rowRelationship, rowCitizenship, rowOccupation, rowCountry, travelPurpose,
    control('returnPeriod', 'ပြန်လည်ရောက်ရှိမည့်ကာလ'), rowRemark,
  ]),
  records('awards', 'ချီးမြှင့်ခြင်းခံရသည့် ဘွဲ့ထူး၊ ဂုဏ်ထူးနှင့် တံဆိပ်များ', [
    awardName, awardYear, control('issuer', 'ဘွဲ့တံဆိပ်အပ်နှင်းသည့် အဖွဲ့အစည်း'), awardOrder, awardOrderDate,
  ]),
];

const staff55: readonly StaffInformationPoint[] = [
  field(name),
  childhoodName,
  otherName,
  ageAndBirthDate,
  group('raceAndReligion', 'လူမျိုးနှင့် ကိုးကွယ်သည့်ဘာသာ', raceAndReligion),
  field(number('height', 'အရပ်အမြင့် (စင်တီမီတာ)')),
  field(control('hairColor', 'ဆံပင်အရောင်')),
  field(control('eyeColor', 'မျက်စိအရောင်')),
  field(notes('visibleMarks', 'ထင်ရှားသည့် အမှတ်အသား')),
  field(control('complexion', 'အသားအရောင်')),
  field(number('weight', 'ကိုယ်အလေးချိန် (ကီလိုဂရမ်)')),
  birthplace,
  group('nrcNumber', 'နိုင်ငံသားစိစစ်ရေးကတ်ပြားအမှတ်', [{ ...nationalId, label: 'နိုင်ငံသားစိစစ်ရေးကတ်ပြားအမှတ်' }]),
  currentAddress,
  permanentAddress,
  field(notes('formerAddresses', 'ယခင်နေထိုင်ခဲ့ဖူးသော ဒေသနှင့် နေရပ်လိပ်စာများ')),
  group('militaryService', 'တပ်မတော်တွင် အမှုထမ်းခဲ့ဖူးမှု', [
    control('militaryPersonalNumber', 'ကိုယ်ပိုင်အမှတ်'),
    date('militaryStartDate', 'တပ်သို့ဝင်သည့်နေ့'),
    control('officerTrainingBatch', 'ဗိုလ်လောင်းသင်တန်း အမှတ်စဉ်'),
    date('commissionDate', 'ပြန်တမ်းဝင်ဖြစ်သည့်နေ့'),
    date('militaryExitDate', 'တပ်ထွက်သည့်နေ့'),
    notes('militaryExitReason', 'တပ်ထွက်သည့်အကြောင်း'),
    notes('militaryUnits', 'အမှုထမ်းဆောင်ခဲ့သောတပ်များ'),
    notes('militaryHistory', 'တပ်တွင်းရာဇဝင်အကျဉ်း / ပြစ်မှု'),
    number('militaryPension', 'အငြိမ်းစားလစာ (ကျပ်)'),
  ]),
  qualifications,
  group('fatherDetails', 'အဘအမည်၊ လူမျိုး၊ ဘာသာ၊ ဇာတိနှင့် အလုပ်အကိုင်', [
    fatherName, catalog('fatherRace', 'အဘ၏လူမျိုး', 'race'), catalog('fatherReligion', 'အဘ၏ဘာသာ', 'religion'),
    control('fatherBirthplace', 'အဘ၏ဇာတိ'), catalogText('fatherOccupation', 'အဘ၏အလုပ်အကိုင်', 'occupation'),
  ]),
  field(notes('fatherAddress', 'အဘ၏ နေရပ်လိပ်စာအပြည့်အစုံ')),
  group('motherDetails', 'အမိအမည်၊ လူမျိုး၊ ဘာသာ၊ ဇာတိနှင့် အလုပ်အကိုင်', [
    motherName, catalog('motherRace', 'အမိ၏လူမျိုး', 'race'), catalog('motherReligion', 'အမိ၏ဘာသာ', 'religion'),
    control('motherBirthplace', 'အမိ၏ဇာတိ'), catalogText('motherOccupation', 'အမိ၏အလုပ်အကိုင်', 'occupation'),
  ]),
  field(notes('motherAddress', 'အမိ၏ နေရပ်လိပ်စာအပြည့်အစုံ')),
  field(choice('parentsCitizensAtBirth', 'မွေးဖွားချိန်တွင် မိဘနှစ်ပါး နိုင်ငံသားဖြစ်မှု', [
    { value: 'yes', label: 'နိုင်ငံသားဖြစ်ပါသည်' }, { value: 'no', label: 'နိုင်ငံသားမဖြစ်ပါ' },
  ])),
  group('currentOccupationAndRank', 'လက်ရှိအလုပ်အကိုင်နှင့် အဆင့်', [role, control('occupationLevel', 'အဆင့်')]),
  field(date('currentPositionDate', 'လက်ရှိရာထူးရသည့်နေ့')),
  field(notes('currentAppointmentBackground', 'လက်ရှိအလုပ်အကိုင်ရရှိလာပုံ')),
  field(choice('appointmentMethod', 'ပြိုင်အရွေးခံ / တိုက်ရိုက်ခန့်', [
    { value: 'competitive', label: 'ပြိုင်အရွေးခံ' }, { value: 'direct', label: 'တိုက်ရိုက်ခန့်' },
  ])),
  field({ ...salary, label: 'လစာဝင်ငွေ (ကျပ်)' }),
  group('departmentAndLocation', 'ဌာနနှင့် နေရာ', [department, control('workLocation', 'အလုပ်နေရာ')]),
  records('awards', 'ချီးမြှင့်ခံရသည့် ဘွဲ့ထူး၊ ဂုဏ်ထူးနှင့် လက်မှတ်များ', [
    control('awardPeriod', 'ချီးမြှင့်ခံရသည့်ကာလ'), awardName, awardOrder, awardOrderDate,
  ]),
  records('trainingHistory', 'တက်ရောက်ခဲ့သည့် သင်တန်းများ', [
    ...period, notes('content', 'သင်တန်းအကြောင်းအရာ'), location, control('level', 'အဆင့်'),
  ]),
  field(notes('jobReferees', 'အလုပ်အကိုင်အတွက် ထောက်ခံသူများ')),
  field(notes('previousOccupation', 'ယခင်လုပ်ကိုင်ဖူးသည့် အလုပ်အကိုင်')),
  records('siblings', 'ညီအစ်ကိုမောင်နှမများ', familyFields55),
  records('fatherSiblings', 'အဘ၏ ညီအစ်ကိုမောင်နှမများ', familyFields55),
  records('motherSiblings', 'အမိ၏ ညီအစ်ကိုမောင်နှမများ', familyFields55),
  records('spouse', 'ခင်ပွန်း / ဇနီးသည်', familyFields55),
  records('children', 'သားသမီးများ', familyFields55),
  records('spouseSiblings', 'ခင်ပွန်း / ဇနီးသည်၏ ညီအစ်ကိုမောင်နှမများ', familyFields55),
  records('spouseFatherAndSiblings', 'ခင်ပွန်း / ဇနီးသည်၏ အဘနှင့် ညီအစ်ကိုမောင်နှမများ', familyFields55),
  records('spouseMotherAndSiblings', 'ခင်ပွန်း / ဇနီးသည်၏ အမိနှင့် ညီအစ်ကိုမောင်နှမများ', familyFields55),
  group('familyPoliticalActivity', 'မိသားစုဝင်များ၏ နိုင်ငံရေးပါတီတွင် ပါဝင်ဆောင်ရွက်မှု', [
    choice('familyPoliticalActivityStatus', 'မိမိနှင့် ဇနီး / ခင်ပွန်းတို့၏ မိဘ၊ မောင်နှမနှင့် သားသမီးများ ပါဝင်မှု', yesNo),
    notes('familyPoliticalActivityDetails', 'ပါဝင်မှု အသေးစိတ်'),
  ]),
  // The source restarts its numbering for these 13 life history items.
  field(notes('schoolsAttended', 'တက်ရောက်ခဲ့ဖူးသော ကျောင်းများနှင့် ခုနှစ်များ')),
  group('lastEducation', 'နောက်ဆုံးအောင်မြင်ခဲ့သည့် ကျောင်းနှင့် အတန်း', [
    control('lastSchool', 'ကျောင်း'), control('lastGrade', 'အတန်း'),
    control('lastExamNumber', 'ခုံအမှတ်'), catalogText('lastSubject', 'ဘာသာရပ်', 'subject'),
  ]),
  field(notes('studentCivicActivity', 'ကျောင်းသားဘဝ နိုင်ငံရေး၊ မြို့ရေး၊ ရွာရေး ဆောင်ရွက်မှုနှင့် တာဝန်')),
  field(notes('interests', 'ဝါသနာနှင့် လေ့လာလိုက်စားခဲ့သည့် ကဏ္ဍများ')),
  records('workAndLocations', 'လုပ်ကိုင်ခဲ့သော အလုပ်အကိုင်များနှင့် ဌာန / မြို့နယ်', [control('rank', 'အဆင့်'), control('department', 'တပ် / ဌာန'), location]),
  field(notes('pastConflictRegionActivity', 'တောခိုခဲ့ဖူးမှု သို့မဟုတ် ပဋိပက္ခဒေသတွင် နေထိုင်စဉ် ဆောင်ရွက်ခဲ့မှု')),
  group('jobChanges', 'အလုပ်အကိုင် ပြောင်းရွှေ့ခဲ့သည့် အကြောင်းရင်းနှင့် လစာ', [
    notes('jobChangeReasons', 'ပြောင်းရွှေ့ခဲ့သည့် အကြောင်းရင်း'), notes('jobChangeSalaries', 'ပြောင်းရွှေ့ခဲ့စဉ် လစာများ'),
  ]),
  field(notes('professionalCivicActivity', 'အလုပ်လုပ်ကိုင်စဉ် နိုင်ငံရေးနှင့် လူမှုရေး ဆောင်ရွက်မှု၊ အဆင့်နှင့် တာဝန်')),
  field(choice('serviceAndPoliticalContacts', 'စစ်ဘက်၊ နယ်ဘက်၊ ရဲဘက်နှင့် နိုင်ငံရေးဘက်တွင် မိတ်ဆွေများ ရှိ / မရှိ', yesNo)),
  records('foreignTravel', 'နိုင်ငံခြားသို့ သွားရောက်ခဲ့မှု', travelFields),
  group('foreignContacts', 'ခင်မင်ရင်းနှီးသော နိုင်ငံခြားသား ရှိ / မရှိ', [
    choice('foreignContactsStatus', 'ခင်မင်ရင်းနှီးသူ ရှိ / မရှိ', yesNo),
    notes('foreignContactsDetails', 'အလုပ်အကိုင်၊ လူမျိုး၊ တိုင်းပြည်နှင့် ရင်းနှီးလာပုံ'),
  ]),
  field(notes('personalReferees', 'မိမိအား ထောက်ခံသည့်ပုဂ္ဂိုလ်များ')),
  group('criminalConvictions', 'ရာဇဝတ်ပြစ်မှုခံရခြင်း ရှိ / မရှိ', [
    choice('criminalConvictionStatus', 'ရာဇဝတ်ပြစ်မှုခံရခြင်း', yesNo),
  ]),
];

export const staffInformationFields: Record<StaffInformationPreset, readonly StaffInformationPoint[]> = {
  18: staff18,
  24: staff24,
  55: staff55,
};
