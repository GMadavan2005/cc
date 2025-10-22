const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');
const cors = require('cors'); // ⬅️ IMPORT CORS

const app = express();
const port = 3001; // Express server running on 3001

// ----------------------------------------------------------------------
// 1. CORS CONFIGURATION (Crucial for connecting React on a different port)
//    This allows all origins to access your API. For production, you 
//    should restrict this to your specific React domain (e.g., 'http://localhost:3000').
app.use(cors()); 
// ----------------------------------------------------------------------

app.use(express.json());
// FIX: Using the simplified static path to solve the ENOENT error
app.use(express.static(path.join(__dirname, 'public'))); 

const dbConfig = {
    host: '127.0.0.1', 
    user: 'root', 
    password: 'Sunitha1@', // **NOTE:** Use environment variables for real projects!
    database: 'certificate_db'
};

// FIX: This route explicitly serves the index.html file from the public directory
app.get('/', (req, res) => {
    res.sendFile('index.html', { root: path.join(__dirname, 'public') });
});

// ----------------------------------------------------------------------
// 2. /verify POST Route (Certificate Lookup)
// ----------------------------------------------------------------------
app.post('/verify', async (req, res) => {
    // Expected React URL: http://localhost:3001/verify
    const { certificateNumber, fullName, certificateCompany } = req.body;
    
    if (!certificateNumber && !fullName && !certificateCompany) {
        return res.status(400).json({ error: 'Please provide at least one search parameter.' });
    }

    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        
        let query = 'SELECT id, certificate_number, full_name, issue_date, position, expiration_date, certificate_company, domain_name, certificate_name FROM certificates WHERE 1=1';
        const params = [];

        // Build query dynamically and securely using parameterized queries
        if (certificateNumber) {
            query += ' AND certificate_number = ?';
            params.push(certificateNumber);
        }
        if (fullName) {
            query += ' AND full_name = ?';
            params.push(fullName);
        }
        if (certificateCompany) {
            query += ' AND certificate_company = ?';
            params.push(certificateCompany);
        }
        
        const [rows] = await connection.execute(query, params);

        if (rows.length === 1) {
            const certificate = rows[0];
            const now = new Date();
            // Ensure expiration_date is a valid Date object for comparison
            const expirationDate = certificate.expiration_date ? new Date(certificate.expiration_date) : null;
            
            let status = 'Valid';
            if (!expirationDate) {
                 status = 'No Expiration Date';
            } else if (expirationDate < now) {
                status = 'Expired';
            }
            
            res.status(200).json({ ...certificate, status });
            
        } else if (rows.length > 1) {
            res.status(200).json({ message: 'Multiple certificates found. Please refine your search.', duplicateFound: true });
        } else {
            res.status(404).json({ message: 'Certificate not found' });
        }
    } catch (err) {
        console.error('Database error in /verify:', err);
        res.status(500).json({ error: 'Database error occurred during verification' });
    } finally {
        if (connection) connection.end();
    }
});

// ----------------------------------------------------------------------
// 3. /add-certificate POST Route
// ----------------------------------------------------------------------
app.post('/add-certificate', async (req, res) => {
    // Expected React URL: http://localhost:3001/add-certificate
    const { certificateNumber, fullName, issueDate, expirationDate, position, certificateCompany, domainName, certificateName } = req.body;
    
    const certValues = [
        certificateNumber || null,
        fullName || null,
        issueDate || null,
        expirationDate || null,
        position || null,
        certificateCompany || null,
        domainName || null,
        certificateName || null
    ];
    
    // Basic validation
    if (!certValues[0] || !certValues[1]) {
        return res.status(400).json({ message: 'Certificate number and full name are required.' });
    }
    
    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const [result] = await connection.execute(
            'INSERT INTO certificates (certificate_number, full_name, issue_date, expiration_date, position, certificate_company, domain_name, certificate_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            certValues
        );
        res.status(200).json({ message: 'Certificate added successfully!', id: result.insertId });
    } catch (err) {
        console.error('Database error in /add-certificate:', err);
        res.status(500).json({ error: 'Database error occurred while adding certificate' });
    } finally {
        if (connection) connection.end();
    }
});

// ----------------------------------------------------------------------
// 4. /delete-certificate/:id DELETE Route
// ----------------------------------------------------------------------
app.delete('/delete-certificate/:id', async (req, res) => {
    // Expected React URL: http://localhost:3001/delete-certificate/123
    const certId = req.params.id;
    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
        const [result] = await connection.execute('DELETE FROM certificates WHERE id = ?', [certId]);
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Certificate not found.' });
        }
        
        res.status(200).json({ message: 'Certificate deleted successfully!' });
    } catch (err) {
        console.error('Database error in /delete-certificate:', err);
        res.status(500).json({ error: 'Failed to delete certificate.' });
    } finally {
        if (connection) connection.end();
    }
});

// ----------------------------------------------------------------------
// 5. Server Listener
// ----------------------------------------------------------------------
app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});