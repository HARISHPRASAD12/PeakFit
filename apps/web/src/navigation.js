import { Activity, BookOpen, CalendarDays, ChartNoAxesColumn, ClipboardList, Droplets, LayoutDashboard, Moon, Scale, Settings, Soup, Sparkles, UserRound, Utensils } from 'lucide-react';

export const workspacePages = [
  {path:'/dashboard',title:'Overview',icon:LayoutDashboard},
  {path:'/assessment',title:'Fitness assessment',icon:ClipboardList},
  {path:'/coach',title:'AI fitness coach',icon:Sparkles},
  {path:'/recipes',title:'AI recipe recommendations',icon:Soup},
  {path:'/workouts',title:'Workout planner',icon:CalendarDays},
  {path:'/nutrition',title:'Nutrition tracker',icon:Utensils,kind:'meal'},
  {path:'/water',title:'Water tracker',icon:Droplets,kind:'water'},
  {path:'/sleep',title:'Sleep tracker',icon:Moon},
  {path:'/weight',title:'Weight tracker',icon:Scale,kind:'weight'},
  {path:'/progress',title:'Fitness progress',icon:ChartNoAxesColumn},
  {path:'/journal',title:'Daily journal',icon:BookOpen},
  {path:'/profile',title:'User profile',icon:UserRound},
  {path:'/settings',title:'Settings',icon:Settings},
];
