import type { CrewCompletionReport } from "./crew";

export type AdminNavSection =
  | "dashboard"
  | "reports"
  | "maintenance-staff"
  | "task-assignments"
  | "locations"
  | "notifications"
  | "analytics"
  | "activity-logs"
  | "profile"
  | "settings";

export type AccountStatus = "Active" | "Disabled";

export type AdminRepairStatus =
  | "Pending"
  | "Approved"
  | "Assigned"
  | "In Progress"
  | "On Hold"
  | "Completed"
  | "Rejected";

export interface StudentUser {
  id: string;
  initials: string;
  name: string;
  email: string;
  status: AccountStatus;
  registrationDate: string;
  reportsSubmitted: number;
  lastActivity: string;
  department: string;
  submittedRequests: {
    id: string;
    title: string;
    location: string;
    status: "Pending" | "In Progress" | "Completed";
    date: string;
  }[];
}

export interface CampusLocationCard {
  id: string;
  name: string;
  subtitle: string;
  status: AccountStatus;
  associatedReports: number;
  floors: string;
  floorDirectory?: { floor: string; rooms: string[] }[];
  notesMarkdown: string;
}

export interface MaintenanceStaffMember {
  id: string;
  universityId?: string;
  initials: string;
  name: string;
  email: string;
  phone?: string;
  department?: string;
  specialty: string;
  status: "Available" | "On Assignment" | "Off Duty";
  accountStatus?: "Active" | "Deactivated";
  activeAssignments: number;
  completedRepairs: number;
}

export type ActivityCategory =
  | "Submitted"
  | "Assignment"
  | "Status update"
  | "Completed"
  | "System"
  | "Account";

export interface ActivityLogEntry {
  id: string;
  title: string;
  category: ActivityCategory;
  actor: string;
  userId?: string;
  userName?: string;
  relatedRequestId?: string;
  dateTime: string;
  detailsMarkdown: string;
  idempotencyKey?: string;
}

export interface AdminRepairRequest {
  id: string;
  title: string;
  location: string;
  reporter: string;
  reporterEmail: string;
  assignedStaff: string;
  status: AdminRepairStatus;
  priority: "Low" | "Medium" | "High" | "Urgent";
  category?: string;
  submittedAt: string;
  submittedDateIso?: string;
  targetCompletionDate?: string;
  completedAtIso?: string;
  rejectionReason?: string;
  archived?: boolean;
  attachment?: string;
  attachmentUrl?: string;
  descriptionMarkdown: string;
  technicianNotesMarkdown?: string;
  updatesTimeline?: {
    id: string;
    timestamp: string;
    updatedBy: string;
    status: AdminRepairStatus;
    note: string;
  }[];
  completionReport?: CrewCompletionReport;
}

export interface AdminNotification {
  id: string;
  requestId: string;
  title: string;
  message: string;
  type:
    | "submitted"
    | "approved"
    | "rejected"
    | "assigned"
    | "status"
    | "overdue"
    | "completed";
  timestamp: string;
  read: boolean;
}

export interface AdminAccountRecord {
  id: string;
  universityId: string;
  name: string;
  email: string;
  role: "Super Admin" | "Operations Admin" | "Review Moderator";
  status: "Active" | "Deactivated";
  permissions: string[];
}

export const INITIAL_STUDENTS: StudentUser[] = [
  {
    id: "USR-001",
    initials: "AC",
    name: "Angela Cruz",
    email: "angela.cruz@students.edu",
    status: "Active",
    registrationDate: "Jan 12, 2025",
    reportsSubmitted: 4,
    lastActivity: "2 hours ago",
    department: "College of Computing & Information Sciences",
    submittedRequests: [
      {
        id: "SR-1048",
        title: "Projector HDMI port loose in Main AVR Theater",
        location: "AVR",
        status: "Pending",
        date: "Today, 10:42 AM",
      },
      {
        id: "SR-1039",
        title: "Air conditioning unit rattling noise",
        location: "Function Hall",
        status: "In Progress",
        date: "May 19, 2025",
      },
    ],
  },
  {
    id: "USR-002",
    initials: "MV",
    name: "Mark Villanueva",
    email: "mark.v@students.edu",
    status: "Active",
    registrationDate: "Jan 18, 2025",
    reportsSubmitted: 2,
    lastActivity: "Today, 9:14 AM",
    department: "College of Engineering & Architecture",
    submittedRequests: [],
  },
  {
    id: "USR-003",
    initials: "SM",
    name: "Sofia Mendoza",
    email: "sofia.m@students.edu",
    status: "Active",
    registrationDate: "Feb 03, 2025",
    reportsSubmitted: 6,
    lastActivity: "Yesterday",
    department: "College of Arts & Sciences",
    submittedRequests: [
      {
        id: "SR-1047",
        title: "Ventilation exhaust fan vibration",
        location: "Dining Hall",
        status: "In Progress",
        date: "Today, 9:26 AM",
      },
    ],
  },
  {
    id: "USR-004",
    initials: "PG",
    name: "Paolo Garcia",
    email: "paolo.g@students.edu",
    status: "Disabled",
    registrationDate: "Feb 11, 2025",
    reportsSubmitted: 1,
    lastActivity: "May 18, 2025",
    department: "College of Business & Accountancy",
    submittedRequests: [],
  },
  {
    id: "USR-005",
    initials: "LR",
    name: "Leah Ramos",
    email: "leah.ramos@students.edu",
    status: "Active",
    registrationDate: "Mar 06, 2025",
    reportsSubmitted: 3,
    lastActivity: "May 22, 2025",
    department: "University Library & Learning Commons",
    submittedRequests: [
      {
        id: "SR-1044",
        title: "Studio mirror track & wall sconce flicker",
        location: "Dance Room",
        status: "Completed",
        date: "May 22, 4:51 PM",
      },
    ],
  },
];

export const INITIAL_LOCATIONS: CampusLocationCard[] = [
  {
    id: "LOC-001",
    name: "AVR",
    subtitle: "Audio-Visual Room & Media Center",
    status: "Active",
    associatedReports: 0,
    floors: "3 Floors · 9 Rooms",
    floorDirectory: [
      { floor: "1st Floor", rooms: ["Main AVR Theater", "Lobby & Briefing Area", "AV Equipment Desk"] },
      { floor: "2nd Floor", rooms: ["Control Booth", "Projection Room 201", "Editing Suite 202"] },
      { floor: "3rd Floor", rooms: ["Recording Studio 301", "Media Archive 302", "Tech Storage 303"] },
    ],
    notesMarkdown:
      "Audio-visual presentation hall, projector systems, acoustic paneling, and sound mixer booths.\n\n- **Coverage:** Full AV, electrical, and HVAC support",
  },
  {
    id: "LOC-002",
    name: "Field",
    subtitle: "Campus Athletic Field & Grounds",
    status: "Active",
    associatedReports: 0,
    floors: "3 Zones · 9 Areas",
    floorDirectory: [
      { floor: "1st Zone (North)", rooms: ["North Bleachers", "Track Oval Lane 1–4", "Field Lighting Tower A"] },
      { floor: "2nd Zone (Center)", rooms: ["Main Pitch Turf", "Dugout & Bench Area", "Scoreboard & PA Post"] },
      { floor: "3rd Zone (South)", rooms: ["South Bleachers", "Grounds Storage Shed", "Perimeter Gate & Drainage"] },
    ],
    notesMarkdown:
      "Outdoor athletic field, track oval, floodlights, bleachers, and grounds drainage.",
  },
  {
    id: "LOC-003",
    name: "Function Hall",
    subtitle: "University Events & Conferences",
    status: "Active",
    associatedReports: 0,
    floors: "3 Floors · 9 Rooms",
    floorDirectory: [
      { floor: "1st Floor", rooms: ["Grand Function Hall", "Reception Foyer", "Catering Prep Room"] },
      { floor: "2nd Floor", rooms: ["Mezzanine Balcony", "VIP Holding Room 201", "Sound & Lighting Booth"] },
      { floor: "3rd Floor", rooms: ["Banquet Storage 301", "Conference Room 302", "Mechanical Room 303"] },
    ],
    notesMarkdown:
      "Multi-purpose university hall for assemblies, seminars, and formal campus events.\n\n- **Coverage:** Stage lighting, HVAC, and movable partition maintenance",
  },
  {
    id: "LOC-004",
    name: "Dining Hall",
    subtitle: "Student & Faculty Dining",
    status: "Active",
    associatedReports: 0,
    floors: "3 Floors · 9 Rooms",
    floorDirectory: [
      { floor: "1st Floor", rooms: ["Main Dining Hall", "Kitchen & Serving Line", "Cold Storage Room"] },
      { floor: "2nd Floor", rooms: ["Mezzanine Dining", "Faculty Dining Room", "Dishwashing & Utility"] },
      { floor: "3rd Floor", rooms: ["Dry Pantry 301", "Exhaust & HVAC Deck", "Staff Locker Room 303"] },
    ],
    notesMarkdown:
      "Main campus dining hall, commercial kitchen refrigeration, plumbing, and seating fixtures.",
  },
  {
    id: "LOC-005",
    name: "Dance Room",
    subtitle: "Performing Arts & Rehearsal Studio",
    status: "Active",
    associatedReports: 0,
    floors: "3 Floors · 9 Rooms",
    floorDirectory: [
      { floor: "1st Floor", rooms: ["Main Dance Studio", "Mirror Wall & Barre Bay", "Sound Console Corner"] },
      { floor: "2nd Floor", rooms: ["Rehearsal Room 201", "Costume & Props Room", "Dressing Room 202"] },
      { floor: "3rd Floor", rooms: ["Studio 301", "Choreography Office", "Equipment & Mat Storage"] },
    ],
    notesMarkdown:
      "Sprung wood flooring, full-length mirrors, studio audio systems, and ventilation.",
  },
  {
    id: "LOC-006",
    name: "Campus Gymnasium",
    subtitle: "Indoor Court & Sports Complex",
    status: "Active",
    associatedReports: 0,
    floors: "3 Floors · 9 Rooms",
    floorDirectory: [
      { floor: "1st Floor", rooms: ["Main Basketball Court", "Locker & Shower Rooms", "Sports Equipment Room"] },
      { floor: "2nd Floor", rooms: ["Upper Bleachers", "Fitness Studio 201", "Athletics Office 202"] },
      { floor: "3rd Floor", rooms: ["Press & Scoreboard Box", "AV Control Booth", "Viewing Gallery"] },
    ],
    notesMarkdown:
      "Indoor sports complex, bleachers, scoreboard electronics, court flooring, and shower plumbing.",
  },
];

export const STAFF_SPECIALTIES = [
  "HVAC & Climate",
  "Plumbing & Structural",
  "Electrical",
  "IT & AV Equipment",
  "Furniture & Fixtures",
  "Safety & Lighting",
  "General Maintenance",
];

export const INITIAL_STAFF: MaintenanceStaffMember[] = [
  {
    id: "STF-000",
    initials: "JD",
    name: "Juan Dela Cruz",
    department: "Facilities & Engineering",
    specialty: "All Specialties",
    email: "juan.delacruz@jdjs.edu",
    status: "Available",
    activeAssignments: 0,
    completedRepairs: 24,
    accountStatus: "Active",
  },
  // 1. HVAC & Climate (3 staff)
  {
    id: "STF-001",
    initials: "PR",
    name: "Pedro Reyes",
    email: "pedro.reyes@jdjs.edu",
    specialty: "HVAC & Climate",
    status: "On Assignment",
    activeAssignments: 3,
    completedRepairs: 48,
    accountStatus: "Active",
  },
  {
    id: "STF-002",
    initials: "LM",
    name: "Luis Morales",
    email: "luis.morales@jdjs.edu",
    specialty: "HVAC & Climate",
    status: "Available",
    activeAssignments: 1,
    completedRepairs: 34,
    accountStatus: "Active",
  },
  {
    id: "STF-003",
    initials: "AV",
    name: "Arturo Velasco",
    email: "arturo.velasco@jdjs.edu",
    specialty: "HVAC & Climate",
    status: "Available",
    activeAssignments: 0,
    completedRepairs: 29,
    accountStatus: "Active",
  },

  // 2. Plumbing & Structural (3 staff)
  {
    id: "STF-004",
    initials: "RD",
    name: "Ramon Diaz",
    email: "ramon.diaz@jdjs.edu",
    specialty: "Plumbing & Structural",
    status: "On Assignment",
    activeAssignments: 2,
    completedRepairs: 39,
    accountStatus: "Active",
  },
  {
    id: "STF-005",
    initials: "NB",
    name: "Nestor Bautista",
    email: "nestor.bautista@jdjs.edu",
    specialty: "Plumbing & Structural",
    status: "Available",
    activeAssignments: 1,
    completedRepairs: 41,
    accountStatus: "Active",
  },
  {
    id: "STF-006",
    initials: "GC",
    name: "Gabriel Castillo",
    email: "gabriel.castillo@jdjs.edu",
    specialty: "Plumbing & Structural",
    status: "Available",
    activeAssignments: 0,
    completedRepairs: 27,
    accountStatus: "Active",
  },

  // 3. Electrical (3 staff)
  {
    id: "STF-007",
    initials: "CT",
    name: "Carlos Tan",
    email: "carlos.tan@jdjs.edu",
    specialty: "Electrical",
    status: "Available",
    activeAssignments: 1,
    completedRepairs: 62,
    accountStatus: "Active",
  },
  {
    id: "STF-008",
    initials: "DS",
    name: "Daniel Soriano",
    email: "daniel.soriano@jdjs.edu",
    specialty: "Electrical",
    status: "On Assignment",
    activeAssignments: 2,
    completedRepairs: 45,
    accountStatus: "Active",
  },
  {
    id: "STF-009",
    initials: "MF",
    name: "Mateo Flores",
    email: "mateo.flores@jdjs.edu",
    specialty: "Electrical",
    status: "Available",
    activeAssignments: 0,
    completedRepairs: 38,
    accountStatus: "Active",
  },

  // 4. IT & AV Equipment (3 staff)
  {
    id: "STF-010",
    initials: "ES",
    name: "Elena Santos",
    email: "elena.santos@jdjs.edu",
    specialty: "IT & AV Equipment",
    status: "Available",
    activeAssignments: 1,
    completedRepairs: 54,
    accountStatus: "Active",
  },
  {
    id: "STF-011",
    initials: "KL",
    name: "Kevin Lim",
    email: "kevin.lim@jdjs.edu",
    specialty: "IT & AV Equipment",
    status: "On Assignment",
    activeAssignments: 2,
    completedRepairs: 33,
    accountStatus: "Active",
  },
  {
    id: "STF-012",
    initials: "HC",
    name: "Hannah Chua",
    email: "hannah.chua@jdjs.edu",
    specialty: "IT & AV Equipment",
    status: "Available",
    activeAssignments: 1,
    completedRepairs: 42,
    accountStatus: "Active",
  },

  // 5. Furniture & Fixtures (3 staff)
  {
    id: "STF-013",
    initials: "RO",
    name: "Ricardo Ocampo",
    email: "ricardo.ocampo@jdjs.edu",
    specialty: "Furniture & Fixtures",
    status: "Available",
    activeAssignments: 1,
    completedRepairs: 36,
    accountStatus: "Active",
  },
  {
    id: "STF-014",
    initials: "VP",
    name: "Victor Perez",
    email: "victor.perez@jdjs.edu",
    specialty: "Furniture & Fixtures",
    status: "On Assignment",
    activeAssignments: 2,
    completedRepairs: 31,
    accountStatus: "Active",
  },
  {
    id: "STF-015",
    initials: "JA",
    name: "Joel Aquino",
    email: "joel.aquino@jdjs.edu",
    specialty: "Furniture & Fixtures",
    status: "Available",
    activeAssignments: 0,
    completedRepairs: 25,
    accountStatus: "Active",
  },

  // 6. Safety & Lighting (3 staff)
  {
    id: "STF-016",
    initials: "MN",
    name: "Marco Navarro",
    email: "marco.navarro@jdjs.edu",
    specialty: "Safety & Lighting",
    status: "Available",
    activeAssignments: 1,
    completedRepairs: 49,
    accountStatus: "Active",
  },
  {
    id: "STF-017",
    initials: "BG",
    name: "Bianca Gomez",
    email: "bianca.gomez@jdjs.edu",
    specialty: "Safety & Lighting",
    status: "On Assignment",
    activeAssignments: 2,
    completedRepairs: 37,
    accountStatus: "Active",
  },
  {
    id: "STF-018",
    initials: "AT",
    name: "Andres Tolentino",
    email: "andres.tolentino@jdjs.edu",
    specialty: "Safety & Lighting",
    status: "Available",
    activeAssignments: 0,
    completedRepairs: 28,
    accountStatus: "Active",
  },

  // 7. General Maintenance (3 staff)
  {
    id: "STF-019",
    initials: "FD",
    name: "Fernando Dela Cruz",
    email: "fernando.delacruz@jdjs.edu",
    specialty: "General Maintenance",
    status: "Available",
    activeAssignments: 1,
    completedRepairs: 58,
    accountStatus: "Active",
  },
  {
    id: "STF-020",
    initials: "SR",
    name: "Samuel Rivera",
    email: "samuel.rivera@jdjs.edu",
    specialty: "General Maintenance",
    status: "On Assignment",
    activeAssignments: 3,
    completedRepairs: 44,
    accountStatus: "Active",
  },
  {
    id: "STF-021",
    initials: "EM",
    name: "Eduardo Mendoza",
    email: "eduardo.mendoza@jdjs.edu",
    specialty: "General Maintenance",
    status: "Available",
    activeAssignments: 0,
    completedRepairs: 35,
    accountStatus: "Active",
  },
];

export const INITIAL_ACTIVITY_LOGS: ActivityLogEntry[] = [
  {
    id: "LOG-001",
    title: "Report SR-1048 was submitted",
    category: "Submitted",
    actor: "Angela Cruz",
    dateTime: "Today, 10:42 AM",
    detailsMarkdown:
      "Student **Angela Cruz** submitted repair request `SR-1048` for **AVR**.\n\n- **Issue:** Projector HDMI wall plate loose in Main AVR Theater\n- **Initial Status:** `Pending`",
  },
  {
    id: "LOG-002",
    title: "Report SR-1047 assigned to Pedro Reyes",
    category: "Assignment",
    actor: "Admin Maria Lopez",
    dateTime: "Today, 9:26 AM",
    detailsMarkdown:
      "Administrator **Maria Lopez** assigned technician **Pedro Reyes** to inspect `SR-1047` in **AVR**.",
  },
  {
    id: "LOG-003",
    title: "Status changed to In Progress",
    category: "Status update",
    actor: "Admin Maria Lopez",
    dateTime: "Yesterday, 3:14 PM",
    detailsMarkdown:
      "Repair request `SR-1045` status transitioned from `Pending` to `In Progress` after parts arrival.",
  },
  {
    id: "LOG-004",
    title: "Report SR-1044 marked as Completed",
    category: "Completed",
    actor: "Admin Maria Lopez",
    dateTime: "May 22, 4:51 PM",
    detailsMarkdown:
      "Technician **Carlos Tan** completed electrical ballast replacement for `SR-1044` in **Dance Room**.",
  },
  {
    id: "LOG-005",
    title: "New location added: Campus Gymnasium",
    category: "System",
    actor: "Admin Maria Lopez",
    dateTime: "May 22, 11:08 AM",
    detailsMarkdown:
      "Added campus location coverage for **Campus Gymnasium** court, bleachers, and locker rooms.",
  },
  {
    id: "LOG-006",
    title: "User account enabled: Nico Lim",
    category: "Account",
    actor: "Admin Maria Lopez",
    dateTime: "May 21, 2:34 PM",
    detailsMarkdown:
      "Re-enabled student reporting privileges for **Nico Lim** (`nico.lim@students.edu`).",
  },
];

export const INITIAL_ADMIN_REQUESTS: AdminRepairRequest[] = [
  {
    id: "SR-1048",
    title: "Projector HDMI port loose in Main AVR Theater",
    location: "AVR · 1st Floor, Main AVR Theater",
    reporter: "Angela Cruz",
    reporterEmail: "angela.cruz@students.edu",
    assignedStaff: "Unassigned",
    status: "Pending",
    priority: "Medium",
    category: "IT & AV Equipment",
    submittedAt: "Dec 11, 10:42 AM",
    submittedDateIso: "2026-12-11",
    targetCompletionDate: "2026-12-14",
    attachment: undefined,
    descriptionMarkdown:
      "The HDMI wall connector in `Main AVR Theater` disconnects whenever a laptop cable is moved.\n\n- **Impact:** Delays slide presentations during morning briefings\n- **Requested action:** Replace HDMI keystone jack",
  },
  {
    id: "SR-1047",
    title: "Kitchen exhaust fan vibration",
    location: "Dining Hall · 1st Floor, Kitchen & Serving Line",
    reporter: "Sofia Mendoza",
    reporterEmail: "sofia.m@students.edu",
    assignedStaff: "Pedro Reyes",
    status: "In Progress",
    priority: "High",
    category: "HVAC & Climate",
    submittedAt: "Dec 09, 9:26 AM",
    submittedDateIso: "2026-12-09",
    targetCompletionDate: "2026-12-10",
    attachment: undefined,
    descriptionMarkdown:
      "Loud mechanical vibration coming from **Exhaust Hood #2** in the Dining Hall kitchen.\n\n- **Assigned to:** `Pedro Reyes`\n- **Safety note:** Kitchen staff shut down hood #2 until fan bearing is replaced",
  },
  {
    id: "SR-1046",
    title: "Air conditioning compressor tripping in Grand Function Hall",
    location: "Function Hall · 1st Floor, Grand Function Hall",
    reporter: "Mark Villanueva",
    reporterEmail: "mark.v@students.edu",
    assignedStaff: "Unassigned",
    status: "Approved",
    priority: "High",
    category: "HVAC & Climate",
    submittedAt: "Dec 10, 2:15 PM",
    submittedDateIso: "2026-12-10",
    targetCompletionDate: "2026-12-13",
    attachment: undefined,
    descriptionMarkdown:
      "Split-type AC unit shuts off every 10 minutes with breaker trip.\n\n- **Approved for dispatch:** Ready for HVAC technician assignment",
  },
  {
    id: "SR-1045",
    title: "Locker room shower valve leak",
    location: "Campus Gymnasium · 1st Floor, Locker & Shower Rooms",
    reporter: "Nico Lim",
    reporterEmail: "nico.lim@students.edu",
    assignedStaff: "Ramon Diaz",
    status: "Assigned",
    priority: "Medium",
    category: "Plumbing & Structural",
    submittedAt: "Dec 08, 11:20 AM",
    submittedDateIso: "2026-12-08",
    targetCompletionDate: "2026-12-09",
    attachment: undefined,
    descriptionMarkdown:
      "Continuous hot-water drip on shower stall #4 in the Campus Gymnasium locker room.",
  },
  {
    id: "SR-1044",
    title: "Studio mirror wall sconce flicker",
    location: "Dance Room · 1st Floor, Main Dance Studio",
    reporter: "Leah Ramos",
    reporterEmail: "leah.ramos@students.edu",
    assignedStaff: "Carlos Tan",
    status: "Completed",
    priority: "Low",
    category: "Safety & Lighting",
    submittedAt: "Nov 22, 4:51 PM",
    submittedDateIso: "2026-11-22",
    targetCompletionDate: "2026-11-25",
    completedAtIso: "2026-11-24",
    attachment: undefined,
    descriptionMarkdown:
      "LED driver replaced on studio sconce in `Main Dance Studio` and tested under load.",
  },
  {
    id: "SR-1043",
    title: "Field floodlight tower A ballast loose",
    location: "Field · 1st Zone (North), Field Lighting Tower A",
    reporter: "Angela Cruz",
    reporterEmail: "angela.cruz@students.edu",
    assignedStaff: "Nestor Bautista",
    status: "On Hold",
    priority: "Medium",
    category: "Safety & Lighting",
    submittedAt: "Nov 28, 1:10 PM",
    submittedDateIso: "2026-11-28",
    targetCompletionDate: "2026-12-15",
    attachment: undefined,
    descriptionMarkdown:
      "Awaiting replacement weatherproof floodlight ballast delivery from supplier.",
  },
  {
    id: "SR-1042",
    title: "Personal laptop charger missing in Reception Foyer",
    location: "Function Hall · 1st Floor, Reception Foyer",
    reporter: "Nico Lim",
    reporterEmail: "nico.lim@students.edu",
    assignedStaff: "Unassigned",
    status: "Rejected",
    priority: "Low",
    category: "General Maintenance",
    submittedAt: "Nov 18, 9:05 AM",
    submittedDateIso: "2026-11-18",
    rejectionReason:
      "Lost personal belongings should be reported to Campus Security Lost & Found rather than Facilities Repair.",
    attachment: undefined,
    descriptionMarkdown:
      "Reported missing personal charger at table C-02; redirected to Campus Security.",
  },
];

export const INITIAL_ADMIN_NOTIFICATIONS: AdminNotification[] = [
  {
    id: "ANOTIF-001",
    requestId: "SR-1048",
    title: "New Repair Request Submitted",
    message:
      "Angela Cruz submitted SR-1048 (Projector HDMI port loose in Main AVR Theater).",
    type: "submitted",
    timestamp: "Today, 10:42 AM",
    read: false,
  },
  {
    id: "ANOTIF-002",
    requestId: "SR-1047",
    title: "Overdue Target Date Alert",
    message:
      "SR-1047 (Kitchen exhaust fan vibration) passed its target completion date (2026-12-10).",
    type: "overdue",
    timestamp: "Today, 8:00 AM",
    read: false,
  },
  {
    id: "ANOTIF-003",
    requestId: "SR-1045",
    title: "Overdue Assignment Alert",
    message:
      "SR-1045 (Locker room shower valve leak) assigned to Ramon Diaz is overdue.",
    type: "overdue",
    timestamp: "Yesterday, 5:00 PM",
    read: false,
  },
  {
    id: "ANOTIF-004",
    requestId: "SR-1044",
    title: "Repair Marked Completed",
    message:
      "Carlos Tan completed SR-1044 (Studio mirror wall sconce flicker).",
    type: "completed",
    timestamp: "Nov 24, 4:51 PM",
    read: true,
  },
];

export const INITIAL_ADMIN_ACCOUNTS: AdminAccountRecord[] = [
  {
    id: "ADM-001",
    universityId: "JDJS-ADM-0001",
    name: "Maria Lopez",
    email: "maria.lopez@jdjs.edu",
    role: "Super Admin",
    status: "Active",
    permissions: [
      "Approve & Reject Requests",
      "Assign Maintenance Staff",
      "Manage Staff & Admin Accounts",
      "Configure System Settings",
      "View Analytics & Activity Logs",
    ],
  },
  {
    id: "ADM-002",
    universityId: "JDJS-ADM-0002",
    name: "Roberto Navarro",
    email: "roberto.navarro@jdjs.edu",
    role: "Operations Admin",
    status: "Active",
    permissions: [
      "Approve & Reject Requests",
      "Assign Maintenance Staff",
      "Manage Buildings & Facilities",
      "View Analytics & Activity Logs",
    ],
  },
];
