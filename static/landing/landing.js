// The demo keeps its own temporary state and never opens the user's workspace.
const demoWorkspaces = {
  personal: [
    { name: 'Field notes', notes: [
      { title: 'A slower Sunday', heading: 'A slower Sunday.', paragraphs: ['Some days are better with a blank page and nowhere in particular to be.'], section: 'A few things to remember', tasks: [['Take the long way home', true], ['Finish the book on the windowsill', false], ['Make something just because', false]], quote: 'Leave a little space for what comes next.' },
      { title: 'Things to make', heading: 'Things to make.', paragraphs: ['A small collection of projects for a free afternoon.'], section: 'Start somewhere', tasks: [['A shelf for the records', false], ['A handwritten recipe book', true], ['A postcard for an old friend', false]], quote: 'Making room is a kind of making, too.' },
      { title: 'Books & margins', heading: 'Books & margins.', paragraphs: ['The best sentences tend to follow you home.', 'Keep a pencil nearby. Write down what stays with you.'], section: 'On the nightstand', tasks: [['Read a chapter before bed', false], ['Return the borrowed poetry collection', false]], quote: 'A margin is a place to begin a conversation.' },
    ] },
    { name: 'Work in progress', notes: [
      { title: 'A small idea', heading: 'A small idea.', paragraphs: ['A walking map of the neighbourhood, drawn from memory.', 'Collect the quiet streets, the good trees, and the places to sit.'], section: 'First steps', tasks: [['Take a notebook outside', true], ['Sketch the first route', false]], quote: 'Start small. See where it goes.' },
    ] },
  ],
  studio: [
    { name: 'Projects', notes: [
      { title: 'A new beginning', heading: 'A new beginning.', paragraphs: ['A shared place for ideas before they become plans.'], section: 'This week', tasks: [['Gather references', true], ['Make a first sketch', false], ['Share the direction', false]], quote: 'Good work starts with paying attention.' },
      { title: 'Working notes', heading: 'Working notes.', paragraphs: ['Keep the useful details close: what worked, what surprised us, and what to try next.'], section: 'Next session', tasks: [['Review the first draft', false], ['Leave time for a second look', false]], quote: 'A little clarity goes a long way.' },
    ] },
  ],
};

const notebook = document.querySelector('.notebook');
const workspaceSelect = document.querySelector('#sample-workspace');
const tree = document.querySelector('#sample-tree');
const preview = document.querySelector('#sample-preview');
const source = document.querySelector('#sample-markdown');
const browse = document.querySelector('.sample-browse');
const folderIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5h6l2 2h10v13H3V7Z"/><path d="M3 10h18"/></svg>';
let activeNote;
let activeFolder;
let workspaceId = 'personal';
const workspaceOptions = document.querySelector('#workspace-options');
const workspaceButtons = [...workspaceOptions.querySelectorAll('[data-workspace]')];

function closeWorkspaceList(restoreFocus = false) {
  workspaceOptions.hidden = true;
  workspaceSelect.setAttribute('aria-expanded', 'false');
  if (restoreFocus) workspaceSelect.focus();
}

function openWorkspaceList() {
  workspaceOptions.hidden = false;
  workspaceSelect.setAttribute('aria-expanded', 'true');
  workspaceButtons.find(button => button.dataset.workspace === workspaceId).focus();
}

function closeDemoSidebar() {
  notebook.classList.remove('notebook--browse');
  browse.setAttribute('aria-expanded', 'false');
}

function renderDemoNote() {
  const note = activeNote;
  preview.replaceChildren();
  function appendText(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    preview.append(element);
    return element;
  }
  appendText('h2', note.heading);
  note.paragraphs.forEach(text => appendText('p', text));
  appendText('h3', note.section);
  const list = document.createElement('ul');
  list.className = 'sample-checklist';
  note.tasks.forEach(([text, done], index) => {
    const item = document.createElement('li');
    item.classList.toggle('is-done', done);
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = done;
    const caption = document.createElement('span');
    caption.textContent = text;
    checkbox.addEventListener('change', () => {
      note.tasks[index][1] = checkbox.checked;
      item.classList.toggle('is-done', checkbox.checked);
      updateDemoSource();
    });
    label.append(checkbox, caption);
    item.append(label);
    list.append(item);
  });
  preview.append(list);
  appendText('blockquote', note.quote);
  document.querySelector('.notebook__filename').textContent = `${note.title}.md`;
  document.querySelector('.document-toolbar > span').textContent = `${activeFolder.name} / ${note.title}`;
  updateDemoSource();
}

function updateDemoSource() {
  const note = activeNote;
  const markdown = `# ${note.heading}\n\n${note.paragraphs.join('\n\n')}\n\n## ${note.section}\n\n${note.tasks.map(([text, done]) => `- [${done ? 'x' : ' '}] ${text}`).join('\n')}\n\n> ${note.quote}`;
  source.textContent = markdown;
  document.querySelector('#sample-summary').textContent = `${markdown.split(/\s+/).length} words · ${note.tasks.filter(task => task[1]).length}/${note.tasks.length} tasks`;
}

function renderDemoWorkspace() {
  tree.replaceChildren();
  const folders = demoWorkspaces[workspaceId];
  folders.forEach((folder, index) => {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'sample-folder';
    toggle.innerHTML = folderIcon;
    toggle.append(document.createTextNode(folder.name));
    toggle.setAttribute('aria-expanded', 'true');
    const notes = document.createElement('div');
    notes.className = 'sample-folder-children';
    const content = document.createElement('div');
    content.className = 'sample-folder-content';
    notes.append(content);
    notes.id = `demo-folder-${index}`;
    toggle.setAttribute('aria-controls', notes.id);
    toggle.addEventListener('click', () => {
      const collapsed = notes.classList.toggle('sample-folder-children--collapsed');
      notes.inert = collapsed;
      toggle.setAttribute('aria-expanded', String(!collapsed));
    });
    folder.notes.forEach(note => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sample-note';
      button.textContent = note.title;
      button.addEventListener('click', () => {
        activeNote = note;
        activeFolder = folder;
        tree.querySelectorAll('.sample-note').forEach(other => {
          other.classList.toggle('sample-note--active', other === button);
          if (other === button) other.setAttribute('aria-current', 'page');
          else other.removeAttribute('aria-current');
        });
        renderDemoNote();
        const wasBrowsing = notebook.classList.contains('notebook--browse');
        closeDemoSidebar();
        if (wasBrowsing) browse.focus();
      });
      content.append(button);
    });
    tree.append(toggle, notes);
  });
  tree.querySelector('.sample-note').click();
}

workspaceSelect.addEventListener('click', () => {
  if (workspaceOptions.hidden) openWorkspaceList();
  else closeWorkspaceList();
});
workspaceSelect.addEventListener('keydown', (event) => {
  if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault();
    openWorkspaceList();
  }
});
workspaceButtons.forEach((button, index) => {
  button.addEventListener('click', () => {
    workspaceId = button.dataset.workspace;
    workspaceSelect.querySelector('span').textContent = button.textContent;
    workspaceButtons.forEach(option => option.setAttribute('aria-selected', String(option === button)));
    renderDemoWorkspace();
    closeWorkspaceList(true);
  });
  button.addEventListener('keydown', (event) => {
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    let next = index + (event.key === 'ArrowDown' ? 1 : -1);
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = workspaceButtons.length - 1;
    workspaceButtons[(next + workspaceButtons.length) % workspaceButtons.length].focus();
  });
});
workspaceOptions.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.stopPropagation();
    closeWorkspaceList(true);
  } else if (event.key === 'Tab') closeWorkspaceList(true);
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.notebook__workspace')) closeWorkspaceList();
});
document.addEventListener('focusin', (event) => {
  if (!event.target.closest('.notebook__workspace')) closeWorkspaceList();
});
browse.addEventListener('click', () => {
  const expanded = notebook.classList.toggle('notebook--browse');
  browse.setAttribute('aria-expanded', String(expanded));
});
notebook.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && notebook.classList.contains('notebook--browse')) {
    closeDemoSidebar();
    browse.focus();
  }
});
document.querySelectorAll('[data-view]').forEach((button) => {
  button.addEventListener('click', () => {
    const markdown = button.dataset.view === 'markdown';
    preview.hidden = markdown;
    source.hidden = !markdown;
    document.querySelectorAll('[data-view]').forEach(option => {
      option.setAttribute('aria-pressed', String(option === button));
    });
  });
});
renderDemoWorkspace();

const header = document.querySelector('.site-header');
const notebookAction = document.querySelector('.header-open');

if (header && notebookAction) {
  const headerObserver = new IntersectionObserver(([entry]) => {
    notebookAction.classList.toggle(
      'header-open--expanded',
      entry.boundingClientRect.top < 0 && entry.intersectionRatio <= 0.9,
    );
  }, { threshold: 0.9 });
  headerObserver.observe(header);
}
