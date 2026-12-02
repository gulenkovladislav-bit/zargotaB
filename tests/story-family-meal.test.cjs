const {test}=require('node:test');
const assert=require('node:assert/strict');
const meal=require('../story-family-meal.js');

test('a dinner is exactly six shares; empty, incomplete and overflowing allocations cannot commit',()=>{
  assert.equal(meal.valid({mother:0,father:0,self:0}),false);
  assert.equal(meal.valid({mother:2,father:2,self:1}),false);
  assert.equal(meal.valid({mother:2,father:2,self:3}),false);
  assert.equal(meal.valid({mother:2,father:2,self:2}),true);
});
test('all 28 possible complete distributions are accepted, including zero shares for a person',()=>{
  let count=0;
  for(let mother=0;mother<=6;mother++)for(let father=0;father<=6-mother;father++){
    assert.equal(meal.valid({mother,father,self:6-mother-father}),true);count++;
  }
  assert.equal(count,28);
});
test('malformed values cannot create shares or silently coerce strings and fractions',()=>{
  for(const value of [-1,NaN,Infinity,1.5,'2',null,undefined]){
    const input={mother:value,father:2,self:2};
    assert.equal(meal.valid(input),false);
    assert.deepEqual(meal.createAllocation(input),{mother:0,father:0,self:0});
  }
  assert.equal(meal.valid(null),false);
  assert.deepEqual(meal.createAllocation({mother:6,father:6,self:6}),{mother:0,father:0,self:0});
});
test('a share can be moved without creating food or mutating the caller state',()=>{
  const original={mother:2,father:2,self:2};
  const taken=meal.changeAllocation(original,'father',-1);
  assert.deepEqual(original,{mother:2,father:2,self:2});
  assert.deepEqual(taken,{mother:2,father:1,self:2});
  assert.deepEqual(meal.changeAllocation(taken,'mother',1),{mother:3,father:1,self:2});
  assert.deepEqual(meal.changeAllocation(original,'mother',1),original);
  assert.deepEqual(meal.changeAllocation({mother:0,father:0,self:0},'mother',-1),{mother:0,father:0,self:0});
});
test('unknown recipients and fractional operations leave the distribution unchanged',()=>{
  const initial={mother:1,father:1,self:1};
  assert.deepEqual(meal.changeAllocation(initial,'stranger',1),initial);
  assert.deepEqual(meal.changeAllocation(initial,'__proto__',1),initial);
  assert.deepEqual(meal.changeAllocation(initial,'mother',.5),initial);
});
test('restoring a draft does not share mutable references with saved state',()=>{
  const saved={mother:1,father:2,self:0};
  const next=meal.createAllocation(saved);next.mother=3;
  assert.deepEqual(saved,{mother:1,father:2,self:0});
  assert.equal(meal.valid({mother:4,father:0,self:0},4),true);
});
