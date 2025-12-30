const express = require('express')
const path = require('path')
const bcrypt = require('bcrypt')
const {open} = require('sqlite')
const sqlite3 = require('sqlite3')
const jwt = require('jsonwebtoken')

const dbpath = path.join(__dirname, 'covid19IndiaPortal.db')

const app = express()
app.use(express.json())

let db = null
const init = async () => {
  try {
    db = await open({
      filename: dbpath,
      driver: sqlite3.Database,
    })
    app.listen(3000, () => {
      console.log('Running')
    })
  } catch (e) {
    console.log(`DB Error : '${e.message}'`)
    process.exit(1)
  }
}

init()

const authentication = async (req, res, next) => {
  let jwtToken
  const authHeader = req.headers['authorization']

  if (authHeader !== undefined) {
    jwtToken = authHeader.split(' ')[1]
  }

  if (jwtToken === undefined) {
    return res.status(401).send('Invalid JWT Token')
  } else {
    jwt.verify(jwtToken, 'SECRETKEY', async (error, payload) => {
      if (error) {
        return res.status(401).send('Invalid JWT Token')
      } else {
        req.username = payload.username
        next()
      }
    })
  }
}

app.post('/register', async (req, res) => {
  const {username, name, password, gender, location} = req.body

  if (password.length < 5) {
    return res.status(400), res.send('Password is too short')
  }
  const hashedPassword = await bcrypt.hash(password, 10)
  const selectUser = `
  SELECT * FROM user WHERE username = '${username}'`
  const dbUser = await db.get(selectUser)
  if (dbUser === undefined) {
    const registerUser = `
  INSERT INTO user
  (username, name, password, gender, location)
  VALUES(
    '${username}',
    '${name}',
    '${hashedPassword}',
    '${gender}',
    '${location}'
  )
  `
    await db.run(registerUser)
    res.status(200)
    res.send('User created successfully')
  } else {
    res.status(400)
    res.send('User already exists')
  }
})
//1
app.post('/login/', async (req, res) => {
  const {username, password} = req.body
  const getUserQ = `SELECT *FROM user WHERE username = '${username}'`
  const dbUser = await db.get(getUserQ)

  if (dbUser === undefined) {
    res.status(400)
    res.send('Invalid user')
  } else {
    const isPassMatched = await bcrypt.compare(password, dbUser.password)

    if (isPassMatched === true) {
      const payload = {username: username}
      const jwtToken = jwt.sign(payload, 'SECRETKEY')
      res.send({jwtToken: jwtToken})
    } else {
      res.status(400)
      res.send('Invalid password')
    }
  }
})

const sT = dbObject => {
  return {
    stateId: dbObject.state_id,
    stateName: dbObject.state_name,
    population: dbObject.population,
  }
}

const dT = dbObject => {
  return {
    districtId: dbObject.district_id,
    districtName: dbObject.district_name,
    stateId: dbObject.state_id,
    cases: dbObject.cases,
    cured: dbObject.cured,
    active: dbObject.active,
    deaths: dbObject.deaths,
  }
}

//2
app.get('/states',authentication, async (req, res) => {
  const getStates = `SELECT * FROM state`
  const sArray = await db.all(getStates)
  res.send(sArray.map(i => sT(i)))
})

//3
app.get('/states/:stateId/', authentication, async (req, res) => {
  const {stateId} = req.params
  const getStateQ = `SELECT * FROM state WHERE state_id = ${stateId};`
  const state = await db.get(getStateQ)
  res.send(sT(state))
})

//4
app.post('/districts/', authentication, async (req, res) => {
  const {districtName, stateId, cases, cured, active, deaths} = req.body
  const createDistrictQ = `
    INSERT INTO district (district_name, state_id, cases, cured, active, deaths)
    VALUES ('${districtName}', ${stateId}, ${cases}, ${cured}, ${active}, ${deaths});`
  await db.run(createDistrictQ)
  res.send('District Successfully Added')
})

//5
app.get('/districts/:districtId/', authentication, async (req, res) => {
  const {districtId} = req.params
  const getDistQ = `SELECT * FROM district WHERE district_id = ${districtId};`
  const district = await db.get(getDistQ)
  res.send(dT(district))
})

//6
app.delete('/districts/:districtId/', authentication, async (req, res) => {
  const {districtId} = req.params
  const deleteDistQ = `DELETE FROM district WHERE district_id = ${districtId};`
  await db.run(deleteDistQ)
  res.send('District Removed')
})

//7
app.put('/districts/:districtId/', authentication, async (req, res) => {
  const {districtId} = req.params
  const {districtName, stateId, cases, cured, active, deaths} = req.body
  const updateDistrictQ = `
    UPDATE district SET
      district_name = '${districtName}', state_id = ${stateId},
       cases = ${cases},cured = ${cured}, active = ${active}, deaths = ${deaths}
    WHERE district_id = ${districtId};`
  await db.run(updateDistrictQ)
  res.send('District Details Updated')
})

//8
app.get('/states/:stateId/stats/', authentication, async (req, res) => {
  const {stateId} = req.params
  const getStatsQ = `
    SELECT 
      SUM(cases) AS totalCases, SUM(cured) AS totalCured, 
      SUM(active) AS totalActive, SUM(deaths) AS totalDeaths
    FROM district WHERE state_id = ${stateId};`
  const stats = await db.get(getStatsQ)
  res.send(stats)
})

module.exports = app

