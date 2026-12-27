import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';
import { pool } from '../src/db.js';

after(async () => { if (pool) await pool.end(); });

test('student auth, admin authoring and server-graded exam flow persist in PostgreSQL', { skip: !pool }, async () => {
  assert.ok(pool, 'DATABASE_URL must be set for integration tests');
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  let userId;
  let subjectId;
  try {
    const suffix = crypto.randomUUID().replaceAll('-', '').slice(0, 12);
    const email = `ci-${suffix}@ethioprep.test`;
    const register = await fetch(base + '/api/auth/register', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'CI Student', email, password: 'safe-test-password-123' })
    });
    assert.equal(register.status, 201);
    const registered = await register.json();
    userId = registered.user.id;
    const studentToken = registered.token;

    const forbidden = await fetch(base + '/api/admin/overview', { headers: { authorization: 'Bearer ' + studentToken } });
    assert.equal(forbidden.status, 403);

    await pool.query("UPDATE users SET role='admin' WHERE id=$1", [userId]);
    const login = await fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'safe-test-password-123' })
    });
    assert.equal(login.status, 200);
    const adminToken = (await login.json()).token;
    const me = await fetch(base + '/api/auth/me', { headers: { authorization: 'Bearer ' + adminToken } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).user.role, 'admin');

    const subjectResponse = await fetch(base + '/api/admin/subjects', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ code: 'CI_' + suffix.toUpperCase(), name: 'CI Test Subject', track: 'both' })
    });
    assert.equal(subjectResponse.status, 201);
    const subject = (await subjectResponse.json()).subject;
    subjectId = subject.id;
    const chapterResponse = await fetch(base + '/api/admin/chapters', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ subjectId, name: 'Integration Chapter' })
    });
    assert.equal(chapterResponse.status, 201);
    const chapterId = (await chapterResponse.json()).chapter.id;

    const questionIds = [];
    for (let i = 0; i < 5; i++) {
      const created = await fetch(base + '/api/admin/questions', {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
        body: JSON.stringify({ chapterId, prompt: `Integration test question number ${i + 1}?`, options: ['Wrong','Correct','Also wrong','Not sure'], correctOption: 1, explanation: 'The second option is correct.', sourceLabel: 'CI-generated test fixture', difficulty: 'easy' })
      });
      assert.equal(created.status, 201);
      questionIds.push((await created.json()).question.id);
    }
    const prematurePublish = await fetch(base + `/api/admin/questions/${questionIds[0]}/publish`, {
      method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ published: true })
    });
    assert.equal(prematurePublish.status, 409, 'unreviewed questions must not be publishable');

    for (const id of questionIds) {
      const reviewed = await fetch(base + `/api/admin/questions/${id}/review`, {
        method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
        body: JSON.stringify({ status: 'approved', notes: 'CI verifies this generated fixture and its answer key.' })
      });
      assert.equal(reviewed.status, 200);
      const published = await fetch(base + `/api/admin/questions/${id}/publish`, {
        method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
        body: JSON.stringify({ published: true })
      });
      assert.equal(published.status, 200);
    }
    const hiddenSubjectExam = await fetch(base + '/api/exams', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ subjectId, questionCount: 5, durationMinutes: 5, difficulty: 'mixed' })
    });
    assert.equal(hiddenSubjectExam.status, 409, 'questions in unpublished subjects must not enter student exams');

    const publishSubject = await fetch(base + `/api/admin/subjects/${subjectId}/publish`, {
      method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ published: true })
    });
    assert.equal(publishSubject.status, 200);

    const studentSubjects = await fetch(base + '/api/learning/subjects');
    assert.equal(studentSubjects.status, 200);
    assert.ok((await studentSubjects.json()).subjects.some(item => item.id === subjectId));

    const start = await fetch(base + '/api/exams', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ subjectId, questionCount: 5, durationMinutes: 5, difficulty: 'mixed' })
    });
    assert.equal(start.status, 201);
    const exam = await start.json();
    assert.equal(exam.questions.length, 5);

    const earlyReview = await fetch(base + `/api/exams/${exam.exam.id}/review`, { headers: { authorization: 'Bearer ' + adminToken } });
    assert.equal(earlyReview.status, 409, 'answer keys must remain hidden until exam submission');

    const invalid = await fetch(base + `/api/exams/${exam.exam.id}/submit`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ answers: [{ questionId: exam.questions[0].id, selectedOption: 5 }] })
    });
    assert.equal(invalid.status, 400);

    const submit = await fetch(base + `/api/exams/${exam.exam.id}/submit`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ answers: exam.questions.map(question => ({ questionId: question.id, selectedOption: 1 })) })
    });
    assert.equal(submit.status, 200);
    const result = (await submit.json()).result;
    assert.equal(result.score, 100);
    assert.equal(result.correct_count, 5);
    const review = await fetch(base + `/api/exams/${exam.exam.id}/review`, { headers: { authorization: 'Bearer ' + adminToken } });
    assert.equal(review.status, 200);
    const reviewData = await review.json();
    assert.equal(reviewData.answers.length, 5);
    assert.equal(reviewData.answers[0].correct_option, 1);
    assert.equal(reviewData.answers[0].explanation, 'The second option is correct.');

    const clientAttemptId = crypto.randomUUID();
    const attemptPayload = { questionId: exam.questions[0].id, selectedOption: 1, durationSeconds: 12, clientAttemptId };
    const firstAttempt = await fetch(base + '/api/learning/attempts', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify(attemptPayload)
    });
    assert.equal(firstAttempt.status, 201);
    assert.equal((await firstAttempt.json()).replayed, false);
    const retriedAttempt = await fetch(base + '/api/learning/attempts', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify(attemptPayload)
    });
    assert.equal(retriedAttempt.status, 200);
    assert.equal((await retriedAttempt.json()).replayed, true);

    const duplicate = await fetch(base + `/api/exams/${exam.exam.id}/submit`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ answers: exam.questions.map(question => ({ questionId: question.id, selectedOption: 1 })) })
    });
    assert.equal(duplicate.status, 409);

    const progress = await fetch(base + '/api/learning/progress', { headers: { authorization: 'Bearer ' + adminToken } });
    assert.equal(progress.status, 200);
    const progressData = await progress.json();
    assert.equal(progressData.progress.accuracy, 100);
    assert.equal(progressData.progress.answered, 6);
    const history = await fetch(base + '/api/exams/history', { headers: { authorization: 'Bearer ' + adminToken } });
    assert.equal((await history.json()).exams.length, 1);
  } finally {
    if (userId) await pool.query('DELETE FROM users WHERE id=$1', [userId]);
    if (subjectId) await pool.query('DELETE FROM subjects WHERE id=$1', [subjectId]);
    await new Promise(resolve => server.close(resolve));
  }
});
