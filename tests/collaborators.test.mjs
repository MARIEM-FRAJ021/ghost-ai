import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const directory = path.dirname(fileURLToPath(import.meta.url));

function loadModule(file, dependencies) {
  const filename = path.join(directory, "..", file);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loadedModule = { exports: {} };
  const loadDependency = (name) => {
    if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
    return dependencies[name];
  };
  vm.runInThisContext(`(function(require, module, exports) { ${source}\n})`, {
    filename,
  })(loadDependency, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}

function fixture() {
  let user = null;
  let records = [
    { id: "c1", projectId: "p1", email: "member@example.com" },
    { id: "c2", projectId: "p1", email: "unknown@example.com" },
    { id: "c3", projectId: "p2", email: "other@example.com" },
  ];
  let clerkUsers = [];
  const roomCreations = [];
  const roomUpdates = [];
  const roomUpserts = [];
  const broadcasts = [];
  const projects = [
    { id: "p1", name: "One", ownerId: "owner" },
    { id: "p2", name: "Two", ownerId: "other-owner" },
  ];
  const prisma = {
    project: {
      findUnique: async ({ where }) => projects.find((project) => project.id === where.id) ?? null,
    },
    projectCollaborator: {
      findFirst: async ({ where }) => records.find((record) => {
        if (record.projectId !== where.projectId) return false;
        if (where.id) return record.id === where.id;
        const values = where.email.in ?? [where.email.equals];
        return values.some((email) => email.toLowerCase() === record.email.toLowerCase());
      }) ?? null,
      findMany: async ({ where }) => records
        .filter((record) => record.projectId === where.projectId)
        .map(({ id, email }) => ({ id, email })),
      create: async ({ data }) => {
        const record = { id: `c${records.length + 1}`, ...data };
        records.push(record);
        return record;
      },
      deleteMany: async ({ where }) => {
        const project = projects.find((item) => item.id === where.projectId);
        const before = records.length;
        if (project?.ownerId === where.project.ownerId) {
          records = records.filter((record) =>
            record.id !== where.id || record.projectId !== where.projectId,
          );
        }
        return { count: before - records.length };
      },
    },
  };
  const clerk = {
    currentUser: async () => user,
    auth: async () => ({ userId: user?.id ?? null }),
    clerkClient: async () => ({
      users: {
        getUserList: async ({ emailAddress, query, limit = 10, offset = 0 }) => {
          let data = clerkUsers;
          if (emailAddress) {
            const lowerEmails = emailAddress.map((e) => e.toLowerCase());
            data = data.filter((u) =>
              u.emailAddresses.some((e) => lowerEmails.includes(e.emailAddress.toLowerCase()))
            );
          } else if (query) {
            const lowerQuery = query.toLowerCase();
            data = data.filter(
              (u) =>
                u.firstName?.toLowerCase().includes(lowerQuery) ||
                u.lastName?.toLowerCase().includes(lowerQuery) ||
                u.username?.toLowerCase().includes(lowerQuery) ||
                u.emailAddresses.some((e) => e.emailAddress.toLowerCase().includes(lowerQuery))
            );
          }
          return {
            data: data.slice(offset, offset + limit),
            totalCount: data.length,
          };
        },
        getUser: async (userId) => {
          const user = clerkUsers.find((u) => u.id === userId);
          return user ?? null;
        },
      },
    }),
  };
  const liveblocks = {
    getOrCreateRoom: async (roomId, options) => {
      roomCreations.push({ roomId, options });
    },
    upsertRoom: async (roomId, options) => {
      roomUpserts.push({ roomId, options });
    },
    updateRoom: async (roomId, options) => {
      roomUpdates.push({ roomId, options });
    },
    broadcastEvent: async (roomId, event) => {
      broadcasts.push({ roomId, event });
    },
    identifyUser: async () => ({ status: 200, body: JSON.stringify({ token: "session-token" }) }),
  };
  const dependencies = {
    "@clerk/nextjs/server": clerk,
    "next/server": { NextResponse: { json: Response.json } },
    // React's per-request memoization; a passthrough keeps each call observable in tests.
    react: { cache: (fn) => fn },
    "@/lib/prisma": { prisma },
    "@/lib/liveblocks": { liveblocks, getUserColor: () => "#000000" },
  };
  dependencies["@/lib/project-access"] = loadModule(path.join("lib", "project-access.ts"), dependencies);
  dependencies["@/lib/project-api"] = loadModule(path.join("lib", "project-api.ts"), dependencies);
  const listRoute = loadModule(path.join("app", "api", "projects", "[projectId]", "collaborators", "route.ts"), dependencies);
  const deleteRoute = loadModule(
    path.join("app", "api", "projects", "[projectId]", "collaborators", "[collaboratorId]", "route.ts"),
    dependencies,
  );
  const liveblocksAuthRoute = loadModule(
    path.join("app", "api", "liveblocks-auth", "route.ts"),
    dependencies,
  );
  const context = (projectId = "p1", collaboratorId = "c1") => ({
    params: Promise.resolve({ projectId, collaboratorId }),
  });
  const request = (email) => new Request("http://localhost", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  return {
    ...listRoute,
    ...deleteRoute,
    context,
    request,
    authenticateLiveblocks: liveblocksAuthRoute.POST,
    setUser: (value) => { user = value; },
    setClerkUsers: (value) => { clerkUsers = value; },
    getRecords: () => records,
    getRoomCreations: () => roomCreations,
    getRoomUpdates: () => roomUpdates,
    getRoomUpserts: () => roomUpserts,
    getBroadcasts: () => broadcasts,
  };
}

function identity(id, email, verified = true) {
  return {
    id,
    primaryEmailAddress: { emailAddress: email },
    emailAddresses: email ? [{
      emailAddress: email,
      verification: { status: verified ? "verified" : "unverified" },
    }] : [],
  };
}

test("owners and verified collaborators can list, with Clerk enrichment and email fallback", async () => {
  const f = fixture();
  f.setUser(identity("owner", "owner@example.com"));
  f.setClerkUsers([
    {
      firstName: "Ada", lastName: "Lovelace", username: null, imageUrl: "https://example.com/ada",
      emailAddresses: [{ emailAddress: "MEMBER@example.com", verification: { status: "verified" } }],
    },
    {
      firstName: "Unverified", lastName: null, username: null, imageUrl: "https://example.com/other",
      emailAddresses: [{ emailAddress: "unknown@example.com", verification: { status: "unverified" } }],
    },
  ]);
  let response = await f.GET(new Request("http://localhost"), f.context());
  assert.equal(response.status, 200);
  let body = await response.json();
  assert.equal(body.role, "owner");
  assert.deepEqual(body.collaborators, [
    { id: "c1", email: "member@example.com", name: "Ada Lovelace", imageUrl: "https://example.com/ada" },
    { id: "c2", email: "unknown@example.com", name: null, imageUrl: null },
  ]);

  f.setUser(identity("member", "MEMBER@example.com"));
  response = await f.GET(new Request("http://localhost"), f.context());
  body = await response.json();
  assert.equal(body.role, "collaborator");
  assert.equal(body.collaborators.length, 2);

  f.setUser(identity("member", "member@example.com", false));
  response = await f.GET(new Request("http://localhost"), f.context());
  assert.equal(response.status, 404);
  f.setUser(null);
  response = await f.GET(new Request("http://localhost"), f.context());
  assert.equal(response.status, 401);
});

test("only the owner can invite, with email validation and case-insensitive duplicates", async () => {
  const f = fixture();
  // Seed verified Clerk users: owner (for self-invite check), existing collaborator (for duplicate check), and new invitee
  f.setClerkUsers([
    {
      id: "owner",
      firstName: "Owner", lastName: "User", username: null, imageUrl: "https://example.com/owner",
      emailAddresses: [{ emailAddress: "owner@example.com", verification: { status: "verified" } }],
    },
    {
      firstName: "Ada", lastName: "Lovelace", username: null, imageUrl: "https://example.com/ada",
      emailAddresses: [{ emailAddress: "MEMBER@example.com", verification: { status: "verified" } }],
    },
    {
      firstName: "New", lastName: "User", username: null, imageUrl: "https://example.com/new",
      emailAddresses: [{ emailAddress: "new@example.com", verification: { status: "verified" } }],
    },
  ]);
  let response = await f.POST(f.request("new@example.com"), f.context());
  assert.equal(response.status, 401);
  f.setUser(identity("member", "member@example.com"));
  response = await f.POST(f.request("new@example.com"), f.context());
  assert.equal(response.status, 403);
  f.setUser(identity("owner", "owner@example.com"));
  response = await f.POST(f.request("invalid"), f.context());
  assert.equal(response.status, 400);
  response = await f.POST(f.request(" MEMBER@EXAMPLE.COM "), f.context());
  assert.equal(response.status, 409);
  response = await f.POST(f.request(" New@Example.com "), f.context());
  assert.equal(response.status, 201);
  assert.equal((await response.json()).collaborator.email, "new@example.com");
  assert.equal(f.getRecords().filter((record) => record.projectId === "p1").length, 3);
});

test("only the project owner can remove a collaborator from that project", async () => {
  const f = fixture();
  let response = await f.DELETE(new Request("http://localhost"), f.context());
  assert.equal(response.status, 401);
  f.setUser(identity("member", "member@example.com"));
  response = await f.DELETE(new Request("http://localhost"), f.context());
  assert.equal(response.status, 403);
  f.setUser(identity("owner", "owner@example.com"));
  response = await f.DELETE(new Request("http://localhost"), f.context("p1", "c3"));
  assert.equal(response.status, 404);
  f.setClerkUsers([{
    id: "member-user",
    emailAddresses: [{
      emailAddress: "member@example.com",
      verification: { status: "verified" },
    }],
  }]);
  response = await f.DELETE(new Request("http://localhost"), f.context());
  assert.equal(response.status, 200);
  assert.equal(f.getRecords().some((record) => record.id === "c1"), false);
  assert.equal(f.getRecords().some((record) => record.id === "c3"), true);
  assert.deepEqual(f.getRoomUpdates(), [
    {
      roomId: "p1",
      options: {
        defaultAccesses: [],
        usersAccesses: { "member-user": null },
      },
    },
    {
      roomId: "p1",
      options: {
        defaultAccesses: [],
        usersAccesses: { "member-user": null },
      },
    },
  ]);
  assert.deepEqual(f.getBroadcasts(), [{
    roomId: "p1",
    event: { type: "ACCESS_REVOKED", userId: "member-user" },
  }]);
});

test("Liveblocks auth grants write access only to the authenticated project member", async () => {
  const f = fixture();
  f.setUser({
    ...identity("member-user", "member@example.com"),
    fullName: "Project Member",
    imageUrl: "https://example.com/member",
  });

  const response = await f.authenticateLiveblocks(new Request("http://localhost", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room: "p1" }),
  }));

  assert.equal(response.status, 200);
  // One upsert creates the room if needed and sets it private with write
  // access for this member only.
  assert.deepEqual(f.getRoomUpserts(), [{
    roomId: "p1",
    options: {
      update: {
        defaultAccesses: [],
        usersAccesses: { "member-user": ["*:write"] },
      },
    },
  }]);
  assert.deepEqual(f.getRoomCreations(), []);
  assert.deepEqual(f.getRoomUpdates(), []);
});
