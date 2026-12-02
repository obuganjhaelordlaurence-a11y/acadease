create table users(id serial primary key,name text not null,email text not null unique,hash text not null,
  role text not null default 'student' check(role in('student','teacher','admin')),
  status text not null default 'pending' check(status in('pending','approved','rejected')),created timestamptz not null default now());
create table class_tasks(id serial primary key,tid int not null references users(id) on delete cascade,subject text not null,title text not null,
  descr text not null default '',type text not null default 'Assignment',due date not null,start date not null default current_date);
create table tasks(id serial primary key,uid int not null references users(id) on delete cascade,cid int references class_tasks(id) on delete cascade,
  subject text not null,title text not null,descr text not null default '',type text not null default 'Assignment',due date not null,
  status text not null default 'Pending',start date not null default current_date);
create index tasks_uid_due on tasks(uid,due);
create table anns(id serial primary key,aid int not null references users(id) on delete cascade,title text not null,body text not null,created timestamptz not null default now());
