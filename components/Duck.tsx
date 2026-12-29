export function Duck({ small = false }: {small?: boolean}) {
  return <svg className={small ? 'duck-small' : 'duck-art'} viewBox="0 0 240 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M48 119C36 107 30 94 31 83C49 96 59 94 73 100C87 86 116 82 142 93C166 104 179 123 178 144C177 169 151 183 115 181C74 179 45 158 48 119Z" fill="#E8C78B" stroke="#8B6D44" strokeWidth="4" strokeLinejoin="round"/>
    <path d="M126 100C107 92 104 78 105 61C105 36 123 22 145 25C169 28 180 47 175 68C172 83 162 96 155 108" fill="#F0D6A4"/>
    <path d="M126 100C107 92 104 78 105 61C105 36 123 22 145 25C169 28 180 47 175 68C172 83 162 96 155 108" stroke="#8B6D44" strokeWidth="4" strokeLinecap="round"/>
    <path d="M170 57C184 55 197 62 200 69C194 78 181 80 168 75" fill="#D97757" stroke="#9B5038" strokeWidth="4" strokeLinejoin="round"/>
    <circle cx="154" cy="53" r="4.5" fill="#39342C"/><circle cx="155" cy="51.5" r="1.3" fill="#FFF9EC"/>
    <path d="M76 129C91 115 121 116 139 128C132 151 99 156 83 141" fill="#DFC084" stroke="#8B6D44" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M125 30L123 18M137 26L140 15" stroke="#8B6D44" strokeWidth="3.5" strokeLinecap="round"/>
  </svg>;
}
