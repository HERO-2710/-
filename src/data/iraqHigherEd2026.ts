import { InstitutionCategory, StudyShift } from '../types/hub';

export interface IraqInstitutionEntry {
  id: string;
  name: string;
  category: Exclude<InstitutionCategory, 'custom'>;
  city?: string;
}

export interface IraqCollegeTypeEntry {
  id: string;
  label: string;
  defaultCollegeName: string;
  departments: string[];
}

export const INSTITUTION_CATEGORY_LABELS: Record<InstitutionCategory, string> = {
  public_university: 'الجامعات الحكومية',
  technical_university: 'الجامعات التقنية',
  private_institution: 'الجامعات والكليات الأهلية',
  technical_institute: 'المعاهد التقنية',
  custom: 'مؤسسة تعليمية مخصصة',
};

export const STUDY_SHIFT_OPTIONS: { id: StudyShift; label: string; shortLabel: string }[] = [
  { id: 'morning', label: 'الدراسة الصباحية', shortLabel: 'صباحي' },
  { id: 'evening', label: 'الدراسة المسائية', shortLabel: 'مسائي' },
];

export function getStudyShiftLabel(shift?: StudyShift): string {
  return shift === 'evening' ? 'مسائي' : 'صباحي';
}

export function getInstitutionCategoryLabel(category?: InstitutionCategory): string {
  if (!category) return '';
  return INSTITUTION_CATEGORY_LABELS[category] ?? '';
}

export const IRAQ_INSTITUTIONS_2026: IraqInstitutionEntry[] = [
  // 1. الجامعات الحكومية (Public Universities)
  { id: 'uob', name: 'جامعة بغداد', category: 'public_university', city: 'بغداد' },
  { id: 'uom', name: 'الجامعة المستنصرية', category: 'public_university', city: 'بغداد' },
  { id: 'uot', name: 'الجامعة التكنولوجية', category: 'public_university', city: 'بغداد' },
  { id: 'nahrain', name: 'جامعة النهرين', category: 'public_university', city: 'بغداد' },
  { id: 'uobasrah', name: 'جامعة البصرة', category: 'public_university', city: 'البصرة' },
  { id: 'uomosul', name: 'جامعة الموصل', category: 'public_university', city: 'نينوى' },
  { id: 'uokufa', name: 'جامعة الكوفة', category: 'public_university', city: 'النجف' },
  { id: 'uobabylon', name: 'جامعة بابل', category: 'public_university', city: 'بابل' },
  { id: 'tu', name: 'جامعة تكريت', category: 'public_university', city: 'صلاح الدين' },
  { id: 'uoanbar', name: 'جامعة الأنبار', category: 'public_university', city: 'الأنبار' },
  { id: 'qu', name: 'جامعة القادسية', category: 'public_university', city: 'الديوانية' },
  { id: 'utq', name: 'جامعة ذي قار', category: 'public_university', city: 'ذي قار' },
  { id: 'uokerbala', name: 'جامعة كربلاء', category: 'public_university', city: 'كربلاء' },
  { id: 'uodiyala', name: 'جامعة ديالى', category: 'public_university', city: 'ديالى' },
  { id: 'uokirkuk', name: 'جامعة كركوك', category: 'public_university', city: 'كركوك' },
  { id: 'uowasit', name: 'جامعة واسط', category: 'public_university', city: 'واسط' },
  { id: 'uomisan', name: 'جامعة ميسان', category: 'public_university', city: 'ميسان' },
  { id: 'mu', name: 'جامعة المثنى', category: 'public_university', city: 'المثنى' },
  { id: 'uosamarra', name: 'جامعة سامراء', category: 'public_university', city: 'صلاح الدين' },
  { id: 'uofallujah', name: 'جامعة الفلوجة', category: 'public_university', city: 'الأنبار' },
  { id: 'uoninevah', name: 'جامعة نينوى', category: 'public_university', city: 'نينوى' },
  { id: 'uotelafer', name: 'جامعة تلعفر', category: 'public_university', city: 'نينوى' },
  { id: 'uohamdaniya', name: 'جامعة الحمدانية', category: 'public_university', city: 'نينوى' },
  { id: 'uoqasim', name: 'جامعة القاسم الخضراء', category: 'public_university', city: 'بابل' },
  { id: 'uoitc', name: 'جامعة تكنولوجيا المعلومات والاتصالات', category: 'public_university', city: 'بغداد' },
  { id: 'karkh', name: 'جامعة الكرخ للعلوم', category: 'public_university', city: 'بغداد' },
  { id: 'ibnsina', name: 'جامعة ابن سينا للعلوم الطبية والصيدلانية', category: 'public_university', city: 'بغداد' },
  { id: 'buog', name: 'جامعة البصرة للنفط والغاز', category: 'public_university', city: 'البصرة' },
  { id: 'jmu', name: 'جامعة جابر بن حيان الطبية', category: 'public_university', city: 'النجف' },
  { id: 'uosumer', name: 'جامعة سومر', category: 'public_university', city: 'ذي قار' },
  { id: 'aliraqia', name: 'الجامعة العراقية', category: 'public_university', city: 'بغداد' },

  // 2. الجامعات التقنية (Technical Universities & Polytechnic)
  { id: 'mtu', name: 'الجامعة التقنية الوسطى', category: 'technical_university', city: 'بغداد' },
  { id: 'ntu', name: 'الجامعة التقنية الشمالية', category: 'technical_university', city: 'نينوى' },
  { id: 'atu', name: 'جامعة الفرات الأوسط التقنية', category: 'technical_university', city: 'النجف' },
  { id: 'stu', name: 'الجامعة التقنية الجنوبية', category: 'technical_university', city: 'البصرة' },
  { id: 'mtu-poly', name: 'كلية البوليتكنيك — الجامعة التقنية الوسطى', category: 'technical_university', city: 'بغداد' },
  { id: 'ntu-poly', name: 'الكلية التقنية الهندسية — الجامعة التقنية الشمالية', category: 'technical_university', city: 'نينوى' },
  { id: 'atu-poly', name: 'الكلية التقنية الهندسية النجف — جامعة الفرات الأوسط التقنية', category: 'technical_university', city: 'النجف' },
  { id: 'stu-poly', name: 'الكلية التقنية الهندسية البصرة — الجامعة التقنية الجنوبية', category: 'technical_university', city: 'البصرة' },

  // 3. الجامعات والكليات الأهلية (Private Universities & Colleges)
  { id: 'alameed', name: 'جامعة العميد', category: 'private_institution', city: 'كربلاء' },
  { id: 'alkafeel', name: 'جامعة الكفيل', category: 'private_institution', city: 'النجف' },
  { id: 'alfarahidi', name: 'جامعة الفراهيدي', category: 'private_institution', city: 'بغداد' },
  { id: 'albayan', name: 'جامعة البيان', category: 'private_institution', city: 'بغداد' },
  { id: 'uruk', name: 'جامعة أوروك', category: 'private_institution', city: 'بغداد' },
  { id: 'alisraa', name: 'جامعة الإسراء', category: 'private_institution', city: 'بغداد' },
  { id: 'almustaqbal', name: 'جامعة المستقبل', category: 'private_institution', city: 'بابل' },
  { id: 'warith', name: 'جامعة وارث الأنبياء', category: 'private_institution', city: 'كربلاء' },
  { id: 'alturath', name: 'جامعة التراث', category: 'private_institution', city: 'بغداد' },
  { id: 'almashreq', name: 'جامعة المشرق', category: 'private_institution', city: 'بغداد' },
  { id: 'almaaqal', name: 'جامعة المعقل', category: 'private_institution', city: 'البصرة' },
  { id: 'alayen', name: 'جامعة العين العراقية', category: 'private_institution', city: 'ذي قار' },
  { id: 'alkitab', name: 'جامعة الكتاب', category: 'private_institution', city: 'كركوك' },
  { id: 'alhadba', name: 'جامعة الحدباء', category: 'private_institution', city: 'نينوى' },
  { id: 'alnoor', name: 'جامعة النور', category: 'private_institution', city: 'نينوى' },
  { id: 'alqalam', name: 'جامعة القلم', category: 'private_institution', city: 'كركوك' },
  { id: 'almustafa-priv', name: 'جامعة المصطفى الأمين', category: 'private_institution', city: 'بغداد' },
  { id: 'mansour', name: 'كلية المنصور الجامعة', category: 'private_institution', city: 'بغداد' },
  { id: 'rafidain', name: 'كلية الرافدين الجامعة', category: 'private_institution', city: 'بغداد' },
  { id: 'mamoon', name: 'كلية المأمون الجامعة', category: 'private_institution', city: 'بغداد' },
  { id: 'baghdad-econ', name: 'كلية بغداد للعلوم الاقتصادية الجامعة', category: 'private_institution', city: 'بغداد' },
  { id: 'dijlah', name: 'كلية دجلة الجامعة', category: 'private_institution', city: 'بغداد' },
  { id: 'hikma', name: 'كلية الحكمة الجامعة', category: 'private_institution', city: 'بغداد' },
  { id: 'alsalam', name: 'كلية السلام الجامعة', category: 'private_institution', city: 'بغداد' },
  { id: 'alnusour', name: 'كلية النسور الجامعة', category: 'private_institution', city: 'بغداد' },
  { id: 'alsafwa', name: 'كلية الصفوة الجامعة', category: 'private_institution', city: 'كربلاء' },
  { id: 'alhussein', name: 'كلية الحسين الهندسية الجامعة', category: 'private_institution', city: 'كربلاء' },
  { id: 'bilad', name: 'كلية بلاد الرافدين الجامعة', category: 'private_institution', city: 'ديالى' },
  { id: 'altoosi', name: 'كلية الشيخ الطوسي الجامعة', category: 'private_institution', city: 'النجف' },
  { id: 'shatt-arab', name: 'كلية شط العرب الجامعة', category: 'private_institution', city: 'البصرة' },
  { id: 'alrasheed', name: 'كلية الرشيد الجامعة', category: 'private_institution', city: 'بغداد' },
  { id: 'alhuda', name: 'كلية الهدى الجامعة', category: 'private_institution', city: 'الأنبار' },

  // 4. المعاهد التقنية (Technical Institutes)
  { id: 'it-baghdad', name: 'معهد التكنولوجيا — بغداد', category: 'technical_institute', city: 'بغداد' },
  { id: 'im-rusafa', name: 'معهد الإدارة التقني — الرصافة', category: 'technical_institute', city: 'بغداد' },
  { id: 'ti-mansour', name: 'المعهد التقني — المنصور', category: 'technical_institute', city: 'بغداد' },
  { id: 'med-mansour', name: 'المعهد الطبي التقني — المنصور', category: 'technical_institute', city: 'بغداد' },
  { id: 'med-baghdad', name: 'المعهد الطبي التقني — بغداد (باب المعظم)', category: 'technical_institute', city: 'بغداد' },
  { id: 'applied-arts', name: 'معهد الفنون التطبيقية — بغداد', category: 'technical_institute', city: 'بغداد' },
  { id: 'ti-baquba', name: 'المعهد التقني — بعقوبة', category: 'technical_institute', city: 'ديالى' },
  { id: 'ti-kut', name: 'المعهد التقني — الكوت', category: 'technical_institute', city: 'واسط' },
  { id: 'ti-suwaira', name: 'المعهد التقني — الصويرة', category: 'technical_institute', city: 'واسط' },
  { id: 'ti-anbar', name: 'المعهد التقني — الأنبار', category: 'technical_institute', city: 'الأنبار' },
  { id: 'ti-mosul', name: 'المعهد التقني — الموصل', category: 'technical_institute', city: 'نينوى' },
  { id: 'ti-kirkuk', name: 'المعهد التقني — كركوك', category: 'technical_institute', city: 'كركوك' },
  { id: 'ti-hawija', name: 'المعهد التقني — الحويجة', category: 'technical_institute', city: 'كركوك' },
  { id: 'ti-aldour', name: 'المعهد التقني — الدور', category: 'technical_institute', city: 'صلاح الدين' },
  { id: 'ti-najaf', name: 'المعهد التقني — النجف', category: 'technical_institute', city: 'النجف' },
  { id: 'ti-kufa', name: 'المعهد التقني — الكوفة', category: 'technical_institute', city: 'النجف' },
  { id: 'ti-karbala', name: 'المعهد التقني — كربلاء', category: 'technical_institute', city: 'كربلاء' },
  { id: 'ti-babylon', name: 'المعهد التقني — بابل', category: 'technical_institute', city: 'بابل' },
  { id: 'ti-musayyib', name: 'المعهد التقني — المسيب', category: 'technical_institute', city: 'بابل' },
  { id: 'ti-diwaniyah', name: 'المعهد التقني — الديوانية', category: 'technical_institute', city: 'الديوانية' },
  { id: 'ti-samawah', name: 'المعهد التقني — السماوة', category: 'technical_institute', city: 'المثنى' },
  { id: 'ti-basrah', name: 'المعهد التقني — البصرة', category: 'technical_institute', city: 'البصرة' },
  { id: 'ti-nasiriyah', name: 'المعهد التقني — الناصرية', category: 'technical_institute', city: 'ذي قار' },
  { id: 'ti-shatrah', name: 'المعهد التقني — الشطرة', category: 'technical_institute', city: 'ذي قار' },
  { id: 'ti-amarah', name: 'المعهد التقني — العمارة', category: 'technical_institute', city: 'ميسان' },
  { id: 'ti-qurna', name: 'المعهد التقني — القرنة', category: 'technical_institute', city: 'البصرة' },
];

export const IRAQ_COLLEGE_TYPES_2026: IraqCollegeTypeEntry[] = [
  {
    id: 'engineering',
    label: 'كلية الهندسة',
    defaultCollegeName: 'كلية الهندسة',
    departments: [
      'هندسة الحاسوب',
      'الهندسة المدنية',
      'الهندسة الكهربائية',
      'الهندسة الميكانيكية',
      'هندسة العمارة',
      'الهندسة الكيمياوية',
      'هندسة النفط والغاز',
      'هندسة الميكاترونكس والروبوتات',
      'هندسة الطب الحياتي',
      'هندسة الاتصالات والمعلومات',
      'هندسة الطيران',
      'هندسة الموارد المائية والبيئة',
      'هندسة المواد',
      'هندسة المساحة',
      'هندسة الطاقة المتجددة والمستدامة',
      'هندسة السيطرة والنظم',
    ],
  },
  {
    id: 'tech_engineering',
    label: 'كلية التقنيات الهندسية / البوليتكنيك',
    defaultCollegeName: 'كلية التقنيات الهندسية',
    departments: [
      'هندسة تقنيات الأمن السيبراني',
      'هندسة تقنيات الحاسوب',
      'هندسة تقنيات المعلومات والاتصالات',
      'هندسة تقنيات الذكاء الاصطناعي والأنظمة الذكية',
      'هندسة تقنيات الأجهزة الطبية',
      'هندسة تقنيات القدرة الكهربائية',
      'هندسة تقنيات البناء والإنشاءات',
      'هندسة تقنيات الميكانيك والقوى',
      'هندسة تقنيات التبريد والتكييف',
      'هندسة تقنيات الوقود والطاقة',
      'هندسة تقنيات المساحة',
      'هندسة تقنيات الإلكترونيك والاتصالات',
      'هندسة تقنيات الميكاترونكس',
      'هندسة تقنيات الكيمياوية والبتروكيمياويات',
    ],
  },
  {
    id: 'cs_ai_cyber',
    label: 'كلية علوم الحاسوب وتكنولوجيا المعلومات / الذكاء الاصطناعي والأمن السيبراني',
    defaultCollegeName: 'كلية علوم الحاسوب وتكنولوجيا المعلومات',
    departments: [
      'هندسة البرمجيات',
      'الأمن السيبراني',
      'الذكاء الاصطناعي وعلم البيانات',
      'علوم الحاسوب',
      'تكنولوجيا المعلومات والاتصالات',
      'الشبكات والأنظمة السحابية',
      'أنظمة المعلومات الإدارية والذكية',
      'الوسائط المتعددة وتطوير الألعاب',
      'المعلوماتية الحيوية',
    ],
  },
  {
    id: 'science',
    label: 'كلية العلوم',
    defaultCollegeName: 'كلية العلوم',
    departments: [
      'علوم الحياة',
      'الكيمياء',
      'الفيزياء',
      'الفيزياء الطبية',
      'الرياضيات التطبيقية',
      'علوم الأرض (الجيولوجيا)',
      'التقنيات الإحيائية',
      'الأدلة الجنائية',
      'التحليلات المرضية',
      'علوم البيئة والطاقة النظيفة',
    ],
  },
  {
    id: 'medical',
    label: 'المجموعة الطبية (طب، طب أسنان، صيدلة، تمريض، تقنيات طبية)',
    defaultCollegeName: 'كلية الطب / العلوم الصحية',
    departments: [
      'الطب العام والجراحة',
      'طب الأسنان',
      'الصيدلة',
      'التمريض',
      'تقنيات المختبرات الطبية',
      'تقنيات الأشعة والسونار',
      'تقنيات التخدير والعناية المركزة',
      'تقنيات البصريات',
      'تقنيات صناعة الأسنان',
      'العلاج الطبيعي والتأهيل الطبي',
      'تقنيات صحة المجتمع',
    ],
  },
  {
    id: 'admin_econ',
    label: 'كلية الإدارة والاقتصاد',
    defaultCollegeName: 'كلية الإدارة والاقتصاد',
    departments: [
      'إدارة الأعمال',
      'المحاسبة',
      'العلوم المالية والمصرفية',
      'الاقتصاد',
      'الإحصاء والمعلوماتية',
      'نظم المعلومات الإدارية',
      'الإدارة العامة',
      'الإدارة الصناعية للنفط والغاز',
      'التسويق الرقمي والتجارة الإلكترونية',
    ],
  },
  {
    id: 'law_politics',
    label: 'كلية القانون والعلوم السياسية',
    defaultCollegeName: 'كلية القانون والعلوم السياسية',
    departments: [
      'القانون العام والخاص',
      'العلوم السياسية',
      'العلاقات الدولية والدبلوماسية',
      'الدراسات الاستراتيجية والأمن الوطني',
    ],
  },
  {
    id: 'education_arts_islamic',
    label: 'كلية التربية والآداب والعلوم الإسلامية',
    defaultCollegeName: 'كلية التربية والآداب',
    departments: [
      'اللغة الإنكليزية',
      'اللغة العربية وآدابها',
      'الترجمة',
      'الإعلام والصحافة الرقمية',
      'التاريخ',
      'الجغرافية ونظم المعلومات الجغرافية (GIS)',
      'العلوم التربوية والنفسية',
      'علم النفس والإرشاد التربوي',
      'علوم القرآن والتربية الإسلامية',
      'الفقه وأصوله',
      'طرائق التدريس وتكنولوجيا التعليم',
    ],
  },
  {
    id: 'arts',
    label: 'كلية الفنون التطبيقية / الجميلة',
    defaultCollegeName: 'كلية الفنون التطبيقية',
    departments: [
      'التصميم الكرافيكي والوسائط الرقمية',
      'التصميم الداخلي والديكور',
      'الفنون التشكيلية',
      'فنون المسرح والسينما والتلفزيون',
      'الخط العربي والزخرفة',
      'التصميم الصناعي',
    ],
  },
  {
    id: 'institute_dept',
    label: 'معهد تقني / إداري',
    defaultCollegeName: 'القسم العلمي في المعهد التقني',
    departments: [
      'تقنيات أنظمة الحاسوب',
      'تقنيات الأمن السيبراني والشبكات',
      'تقنيات المختبرات الطبية',
      'تقنيات التمريض',
      'تقنيات الصيدلة',
      'تقنيات التخدير',
      'تقنيات الأشعة',
      'تقنيات المساحة',
      'التقنيات المدنية والبناء',
      'التقنيات الكهربائية',
      'التقنيات الميكانيكية',
      'تقنيات التبريد والتكييف',
      'تقنيات الإلكترونيك والاتصالات',
      'تقنيات المحاسبة',
      'تقنيات الإدارة القانونية والمكتبية',
      'تقنيات إدارة المواد والموارد البشرية',
    ],
  },
];

export function normalizeArabicSearch(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}
